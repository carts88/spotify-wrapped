import { useEffect, useMemo, useState } from 'react';
import { CLIENT_ID, REDIRECT_URI, handleRedirect, login, logout, setClientId } from './auth.js';
import { getMe, getRecentlyPlayed, getTopArtists, getTopTracks } from './api.js';
import { summarize, summarizeRecent, topExtras, topGenres } from './stats.js';
import Library from './Library.jsx';
import ListeningTime from './Listening.jsx';
import { AccountMenu } from '@/components/AccountMenu';
import { BarList } from '@/components/BarList';
import { RankedList } from '@/components/RankedList';
import { StatBand } from '@/components/StatBand';
import { Wordmark } from '@/components/Wordmark';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn, spotifyImage as img } from '@/lib/utils';

const RANGES = [
  { id: 'short_term', label: 'Last 4 weeks' },
  { id: 'medium_term', label: 'Last 6 months' },
  { id: 'long_term', label: 'Last 12 months' },
  { id: 'listening', label: 'Listening time' },
  { id: 'library', label: 'Library' },
];
const LIVE_TABS = new Set(['listening', 'library']); // tabs that aren't a top-items time range

export default function App() {
  const [status, setStatus] = useState('loading'); // loading | setup | login | ready
  const [error, setError] = useState('');

  useEffect(() => {
    if (!CLIENT_ID) return setStatus('setup');
    handleRedirect()
      .then((ok) => setStatus(ok ? 'ready' : 'login'))
      .catch((e) => {
        setError(e.message);
        setStatus('login');
      });
  }, []);

  return (
    <TooltipProvider>
      {status === 'loading' && <p className="sr-only">Loading…</p>}
      {status === 'setup' && <Setup />}
      {status === 'login' && <Login error={error} />}
      {status === 'ready' && (
        <Wrapped
          onLogout={() => {
            logout();
            setStatus('login');
          }}
        />
      )}
    </TooltipProvider>
  );
}

function Splash({ children }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-6 px-6 py-16">
      <Wordmark className="text-5xl sm:text-6xl" />
      {children}
    </main>
  );
}

function Setup() {
  const [id, setId] = useState('');
  return (
    <Splash>
      <p className="text-lg text-muted-foreground">
        To get started, create a free app on the{' '}
        <a className="text-foreground underline underline-offset-4" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
          Spotify Developer Dashboard
        </a>{' '}
        and add this Redirect URI:
      </p>
      <code className="rounded-md bg-card px-3 py-2 font-mono text-sm break-all text-primary">{REDIRECT_URI}</code>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (id.trim()) {
            setClientId(id);
            location.reload();
          }
        }}
      >
        <Field className="flex-1">
          <FieldLabel htmlFor="client-id">Your app's Client ID</FieldLabel>
          <Input id="client-id" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off" />
        </Field>
        <Button type="submit">Save Client ID</Button>
      </form>
    </Splash>
  );
}

function Login({ error }) {
  return (
    <Splash>
      <p className="max-w-md text-xl text-muted-foreground">
        Your top artists, songs and listening time, whenever you want them. No waiting for December.
      </p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button size="lg" className="w-fit" onClick={login}>
        Log in with Spotify
      </Button>
    </Splash>
  );
}

function Wrapped({ onLogout }) {
  const [range, setRange] = useState('medium_term');
  const [me, setMe] = useState(null);
  const [recent, setRecent] = useState([]);
  const [cache, setCache] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    getMe().then(setMe).catch((e) => setError(e.message));
    getRecentlyPlayed().then(setRecent).catch(() => {});
  }, []);

  useEffect(() => {
    if (LIVE_TABS.has(range) || cache[range]) return;
    Promise.all([getTopArtists(range), getTopTracks(range)])
      .then(([artists, tracks]) => setCache((c) => ({ ...c, [range]: { artists, tracks } })))
      .catch((e) => setError(e.message));
  }, [range, cache]);

  const data = cache[range];
  const stats = useMemo(
    () => (data ? { ...summarize(data.tracks, data.artists, recent), ...topExtras(data.tracks, data.artists) } : null),
    [data, recent]
  );
  const genres = useMemo(() => (data ? topGenres(data.artists) : []), [data]);
  const recentStats = useMemo(() => summarizeRecent(recent), [recent]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-5 pt-6 pb-16">
      <header className="flex items-center justify-between gap-4 border-b pb-4">
        <Wordmark className="text-2xl" />
        <AccountMenu me={me} onLogout={onLogout} />
      </header>

      <Tabs value={range} onValueChange={setRange} className="gap-8">
        <div className="-mx-5 overflow-x-auto px-5">
          <TabsList variant="line">
            {RANGES.map((r) => (
              <TabsTrigger key={r.id} value={r.id} className="px-3 text-base">
                {r.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {RANGES.map((r) => (
          <TabsContent key={r.id} value={r.id} className="flex flex-col gap-8 text-base">
            {r.id === 'listening' ? (
              <ListeningTime recentMinutes={recentStats.recentMinutes} recentSince={recentStats.recentSince} />
            ) : r.id === 'library' ? (
              <Library me={me} />
            ) : !data ? (
              !error && <RangeSkeleton />
            ) : data.tracks.length === 0 && data.artists.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>Not enough listening yet</EmptyTitle>
                  <EmptyDescription>Spotify needs more plays in this period. Try a longer range.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <RangeView data={data} stats={stats} genres={genres} />
            )}
          </TabsContent>
        ))}
      </Tabs>

      <footer className="border-t pt-4 text-xs text-muted-foreground">
        Data from the Spotify Web API. Spotify works out "Last 12 months" from roughly the past year of history.
      </footer>
    </div>
  );
}

function RangeView({ data, stats, genres }) {
  const n = data.tracks.length;
  const topArtist = data.artists[0];
  const cards = [
    stats.topGenre && ['Top genre', stats.topGenre],
    [`Artists in your top ${n} songs`, stats.uniqueArtists],
    topArtist && stats.topArtistSongs > 0 && [`Of your top ${n} songs are by ${topArtist.name}`, stats.topArtistSongs],
    stats.decade && ['Favorite decade', stats.decade],
    stats.oldest && [`Oldest song in your top ${n}: ${stats.oldest.t.name}`, stats.oldest.year],
    stats.newest && [`Newest song in your top ${n}: ${stats.newest.t.name}`, stats.newest.year],
    stats.avgLength && ['Average song length', stats.avgLength],
    stats.explicitPct != null && ['Of your top songs are explicit', `${stats.explicitPct}%`],
    stats.mainstream != null && ['Mainstream score, out of 100', stats.mainstream],
  ].filter(Boolean);

  return (
    <>
      <Hero artist={data.artists[0]} track={data.tracks[0]} />
      <StatBand stats={cards} />
      <div className="grid gap-6 md:grid-cols-2">
        <RankedList
          title="Top artists"
          items={data.artists}
          render={(a) => ({
            key: a.id,
            image: img(a.images),
            title: a.name,
            sub: a.genres?.slice(0, 2).join(', '),
            url: a.external_urls?.spotify,
          })}
        />
        <RankedList
          title="Top songs"
          items={data.tracks}
          render={(t) => ({
            key: t.id,
            image: img(t.album?.images),
            title: t.name,
            sub: t.artists.map((a) => a.name).join(', '),
            url: t.external_urls?.spotify,
          })}
        />
      </div>
      {genres.length > 0 && (
        <BarList title="Top genres" items={genres.map((g) => ({ name: g.name, value: g.pct }))} />
      )}
      {stats.onRepeat && (
        <OnRepeat {...stats.onRepeat} since={stats.recentSince} minutes={stats.recentMinutes} />
      )}
    </>
  );
}

function RangeSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-[3fr_2fr]" aria-label="Loading your top artists and songs">
      <Skeleton className="aspect-square w-full" />
      <Skeleton className="aspect-square w-full self-end" />
    </div>
  );
}

/** Top artist and top song as two record sleeves: square art with the name set underneath. */
function Hero({ artist, track }) {
  return (
    <section className="grid gap-x-6 gap-y-3 md:grid-cols-[3fr_2fr]">
      {artist && (
        <Sleeve
          href={artist.external_urls?.spotify}
          image={img(artist.images, 'large')}
          label="Your top artist"
          title={artist.name}
          titleClass="text-5xl sm:text-6xl lg:text-7xl"
        />
      )}
      {track && (
        <Sleeve
          href={track.external_urls?.spotify}
          image={img(track.album?.images, 'large')}
          label="Your top song"
          title={track.name}
          sub={track.artists.map((a) => a.name).join(', ')}
          titleClass="text-3xl sm:text-4xl"
        />
      )}
    </section>
  );
}

function Sleeve({ href, image, label, title, sub, titleClass }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group row-span-3 grid min-w-0 grid-rows-subgrid not-first:max-md:mt-8"
    >
      <div className="aspect-square self-end overflow-hidden rounded-md bg-card shadow-[0_24px_48px_-24px_rgb(0_0_0/0.6)]">
        {image && <img src={image} alt="" className="size-full object-cover" />}
      </div>
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex flex-col gap-2">
        <strong className={cn('text-display break-words group-hover:underline', titleClass)}>
          {title}
        </strong>
        {sub && <span className="text-lg text-muted-foreground">{sub}</span>}
      </div>
    </a>
  );
}

function OnRepeat({ track, count, since, minutes }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>On repeat right now</CardTitle>
      </CardHeader>
      <CardContent className="text-base text-muted-foreground">
        Since {since.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} you've played{' '}
        <strong className="text-foreground">{minutes} minutes</strong> across your last 50 plays, and{' '}
        <strong className="text-foreground">{track.name}</strong> by {track.artists[0]?.name} came up {count} times.
      </CardContent>
    </Card>
  );
}
