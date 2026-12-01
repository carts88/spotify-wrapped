import { useEffect, useMemo, useState } from 'react';
import {
  countSavedAlbums,
  countSavedShows,
  getFollowedArtists,
  getLikedSongs,
  getPlaylists,
  getTopArtists,
} from './api.js';
import { hasScopes, login } from './auth.js';
import { summarizeLibrary } from './stats.js';
import { BarChart } from '@/components/BarChart';
import { RankedList } from '@/components/RankedList';
import { StatBand } from '@/components/StatBand';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { spotifyImage } from '@/lib/utils';

const LIBRARY_SCOPES = ['user-library-read', 'user-follow-read', 'playlist-read-private'];

const num = (n) => Math.round(n).toLocaleString();
const plural = (n, word) => `${num(n)} ${word}${Math.round(n) === 1 ? '' : 's'}`;
const fmtDate = (s) => new Date(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

// Kept for the whole visit, so switching tabs doesn't fetch a large library again.
let loading = null;

/** Loads each part separately so one failure doesn't hide the rest. */
function loadLibrary(onProgress) {
  const parts = {
    'liked songs': getLikedSongs(onProgress),
    'followed artists': getFollowedArtists(),
    playlists: getPlaylists(),
    'saved albums': countSavedAlbums(),
    podcasts: countSavedShows(),
    'top artists': getTopArtists('long_term'),
  };
  return Promise.allSettled(Object.values(parts)).then((results) => {
    const names = Object.keys(parts);
    const value = (i) => (results[i].status === 'fulfilled' ? results[i].value : undefined);
    return {
      liked: value(0),
      followed: value(1),
      playlists: value(2),
      albums: value(3),
      shows: value(4),
      topArtists: value(5),
      failed: names.filter((_, i) => results[i].status === 'rejected'),
    };
  });
}

export default function Library({ me }) {
  const allowed = hasScopes(...LIBRARY_SCOPES);
  const [data, setData] = useState(null);
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    loading ||= loadLibrary((loaded, total) => live && setProgress({ loaded, total }));
    loading.then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [allowed]);

  const stats = useMemo(
    () => data && summarizeLibrary({ ...data, me }),
    [data, me]
  );

  if (!allowed) {
    return (
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Log in again to see your library</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-4 text-muted-foreground">
          <p>
            Your liked songs, saved albums, followed artists and playlists need extra permissions that your current
            login doesn't have. Spotify will ask you to allow them.
          </p>
          <Button onClick={login}>Log in with Spotify</Button>
        </CardContent>
      </Card>
    );
  }

  if (!stats) {
    return (
      <div className="flex flex-col gap-4" aria-live="polite">
        <p className="text-muted-foreground">
          {progress
            ? `Loading your liked songs: ${num(progress.loaded)} of ${num(progress.total)}…`
            : 'Loading your library…'}
        </p>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  const s = stats;
  const figures = [
    data.albums != null && ['Saved albums', num(data.albums)],
    data.followed && ['Artists you follow', num(s.followedCount)],
    data.playlists && ['Playlists you made', num(s.ownPlaylistCount)],
    data.playlists && s.playlistCount > s.ownPlaylistCount && ["Other people's playlists you saved", num(s.playlistCount - s.ownPlaylistCount)],
    data.playlists && ['Songs across your playlists', num(s.ownPlaylistSongs)],
    data.shows != null && data.shows > 0 && ['Podcasts you follow', num(data.shows)],
    s.likedArtists && ['Artists in your liked songs', num(s.likedArtists)],
    s.likesPerMonth && ['Songs liked in an average month', s.likesPerMonth.toFixed(1)],
    s.explicitPct != null && ['Liked songs marked explicit', `${s.explicitPct}%`],
  ].filter(Boolean);

  return (
    <>
      {data.failed.length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>Spotify wouldn't send your {data.failed.join(', ')}, so those stats are missing.</AlertDescription>
        </Alert>
      )}

      {data.liked && (
        <section className="flex flex-col gap-3">
          <p className="text-xl text-muted-foreground sm:text-2xl">You've liked</p>
          <p className="w-fit pb-[0.06em] text-display text-[clamp(4.5rem,17vw,10rem)] tracking-[-0.05em] text-brand-gradient tabular-nums">
            {num(s.likedCount)}
          </p>
          <p className="text-2xl font-semibold tracking-tight sm:text-3xl">songs.</p>
          {s.likedCount > 0 && (
            <p className="text-lg text-muted-foreground">
              That's {plural(s.likedMs / 3_600_000, 'hour')} of music, or about {(s.likedMs / 86_400_000).toFixed(1)} days
              back to back.
            </p>
          )}
        </section>
      )}

      <StatBand stats={figures} />

      {s.firstLiked && (
        <div className="grid gap-6 md:grid-cols-2">
          <LikedCard label="The first song you liked" item={s.firstLiked} />
          <LikedCard label="The song you liked most recently" item={s.lastLiked} />
        </div>
      )}

      {s.likesPerYear?.length > 1 && (
        <BarChart
          title="Songs liked each year"
          bars={s.likesPerYear.map((y) => ({ key: String(y.year), label: String(y.year), value: y.count }))}
          format={(v) => plural(v, 'song')}
          short={num}
        />
      )}

      {s.decades?.length > 1 && (
        <BarChart
          title="Your liked songs by release decade"
          bars={s.decades.map((d) => ({ key: String(d.decade), label: `${d.decade}s`, value: d.count }))}
          format={(v) => plural(v, 'song')}
          short={num}
        />
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {s.mostLikedArtists?.length > 0 && (
          <RankedList
            title="Artists you've liked the most songs by"
            items={s.mostLikedArtists}
            render={(a) => ({ key: a.id, title: a.name, url: a.url, time: plural(a.count, 'song') })}
          />
        )}
        {s.topNotFollowed?.length > 0 && (
          <RankedList
            title="Top artists you don't follow"
            items={s.topNotFollowed}
            render={(a) => ({
              key: a.id,
              image: spotifyImage(a.images),
              title: a.name,
              sub: 'From your top artists of the last 12 months',
              url: a.external_urls?.spotify,
            })}
          />
        )}
        {s.biggestPlaylists?.length > 0 && (
          <RankedList
            title="Your biggest playlists"
            items={s.biggestPlaylists}
            render={(p) => ({
              key: p.id,
              image: spotifyImage(p.images),
              title: p.name,
              url: p.external_urls?.spotify,
              time: plural(p.trackCount, 'song'),
            })}
          />
        )}
      </div>
    </>
  );
}

function LikedCard({ label, item }) {
  const { track, added_at } = item;
  const image = spotifyImage(track.album?.images);
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        {image ? (
          <img src={image} alt="" className="size-20 shrink-0 rounded-sm object-cover" />
        ) : (
          <div className="size-20 shrink-0 rounded-sm bg-muted" />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm text-muted-foreground">
            {label}, {fmtDate(added_at)}
          </span>
          <a
            href={track.external_urls?.spotify}
            target="_blank"
            rel="noreferrer"
            className="truncate text-xl font-semibold hover:underline"
          >
            {track.name}
          </a>
          <span className="truncate text-muted-foreground">{track.artists?.map((a) => a.name).join(', ')}</span>
        </div>
      </CardContent>
    </Card>
  );
}
