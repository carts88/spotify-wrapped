// Derive "Wrapped"-style stats from top artists / tracks / recent plays.

export function topGenres(artists, n = 8) {
  const counts = {};
  artists.forEach((a, i) => {
    const weight = 50 - i; // higher-ranked artists count more
    (a.genres || []).forEach((g) => (counts[g] = (counts[g] || 0) + weight));
  });
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);
  const max = sorted[0]?.[1] || 1;
  return sorted.map(([name, score]) => ({ name, pct: score / max }));
}

export function summarize(tracks, artists, recent) {
  const out = {};

  const artistIds = new Set(tracks.flatMap((t) => t.artists.map((a) => a.id)));
  out.uniqueArtists = artistIds.size;

  if (tracks.length) {
    const avgMs = tracks.reduce((s, t) => s + t.duration_ms, 0) / tracks.length;
    out.avgLength = fmtDuration(avgMs);
  }

  const decades = {};
  tracks.forEach((t) => {
    const y = parseInt(t.album?.release_date?.slice(0, 4), 10);
    if (y) decades[Math.floor(y / 10) * 10] = (decades[Math.floor(y / 10) * 10] || 0) + 1;
  });
  const topDecade = Object.entries(decades).sort((a, b) => b[1] - a[1])[0];
  if (topDecade) out.decade = `${topDecade[0]}s`;

  const pops = tracks.map((t) => t.popularity).filter((p) => typeof p === 'number');
  if (pops.length) out.mainstream = Math.round(pops.reduce((a, b) => a + b, 0) / pops.length);

  const genres = topGenres(artists, 1);
  if (genres.length) out.topGenre = genres[0].name;

  return { ...out, ...summarizeRecent(recent) };
}

/** Minutes played and the song on repeat across the last (up to 50) plays. */
export function summarizeRecent(recent) {
  const out = {};
  if (!recent.length) return out;
  const ms = recent.reduce((s, r) => s + r.track.duration_ms, 0);
  out.recentMinutes = Math.round(ms / 60000);
  out.recentSince = new Date(recent[recent.length - 1].played_at);
  const plays = {};
  recent.forEach((r) => {
    const k = r.track.id;
    plays[k] = plays[k] || { track: r.track, count: 0 };
    plays[k].count++;
  });
  const top = Object.values(plays).sort((a, b) => b.count - a.count)[0];
  if (top && top.count > 1) out.onRepeat = top;
  return out;
}

export function fmtDuration(ms) {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Extra figures from the top songs: explicit share, oldest and newest release, top artist's share. */
export function topExtras(tracks, artists) {
  const out = {};
  if (!tracks.length) return out;
  out.explicitPct = Math.round((tracks.filter((t) => t.explicit).length / tracks.length) * 100);
  const dated = tracks
    .map((t) => ({ t, year: parseInt(t.album?.release_date?.slice(0, 4), 10) }))
    .filter((d) => d.year > 0)
    .sort((a, b) => a.year - b.year);
  if (dated.length) {
    out.oldest = dated[0];
    out.newest = dated[dated.length - 1];
  }
  const topArtist = artists[0];
  if (topArtist) {
    out.topArtistSongs = tracks.filter((t) => t.artists.some((a) => a.id === topArtist.id)).length;
  }
  return out;
}

/**
 * Stats for the Library tab. liked: saved-track objects ({ added_at, track }); followed: artist objects;
 * playlists: simplified playlist objects; topArtists: long-term top artists; me: the user's profile.
 */
export function summarizeLibrary({ liked = [], followed = [], playlists = [], topArtists = [], me }) {
  const out = {};
  const songs = liked.filter((l) => l.track);
  out.likedCount = songs.length;
  out.likedMs = songs.reduce((s, l) => s + (l.track.duration_ms || 0), 0);

  if (songs.length) {
    const byDate = [...songs].sort((a, b) => Date.parse(a.added_at) - Date.parse(b.added_at));
    out.firstLiked = byDate[0];
    out.lastLiked = byDate[byDate.length - 1];

    const years = {};
    const decades = {};
    const artists = new Map();
    let explicit = 0;
    for (const { added_at, track } of songs) {
      const y = new Date(added_at).getFullYear();
      if (y) years[y] = (years[y] || 0) + 1;
      const released = parseInt(track.album?.release_date?.slice(0, 4), 10);
      if (released) {
        const d = Math.floor(released / 10) * 10;
        decades[d] = (decades[d] || 0) + 1;
      }
      if (track.explicit) explicit++;
      for (const a of track.artists || []) {
        const e = artists.get(a.id) || { id: a.id, name: a.name, url: a.external_urls?.spotify, count: 0 };
        e.count++;
        artists.set(a.id, e);
      }
    }
    // Fill in years with no likes so the chart has no gaps.
    const ys = Object.keys(years).map(Number);
    out.likesPerYear = [];
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.likesPerYear.push({ year: y, count: years[y] || 0 });
    out.decades = Object.entries(decades)
      .map(([d, count]) => ({ decade: Number(d), count }))
      .sort((a, b) => a.decade - b.decade);
    out.explicitPct = Math.round((explicit / songs.length) * 100);
    out.likedArtists = artists.size;
    out.mostLikedArtists = [...artists.values()].sort((a, b) => b.count - a.count).slice(0, 50);

    const months = Math.max(1, (Date.now() - Date.parse(out.firstLiked.added_at)) / (30.44 * 86_400_000));
    out.likesPerMonth = songs.length / months;
  }

  out.followedCount = followed.length;
  if (followed.length && topArtists.length) {
    const following = new Set(followed.map((a) => a.id));
    out.topNotFollowed = topArtists.filter((a) => !following.has(a.id));
  }

  const trackCount = (p) => p.tracks?.total ?? p.items?.total ?? 0;
  const own = playlists.filter((p) => p.owner?.id === me?.id);
  out.playlistCount = playlists.length;
  out.ownPlaylistCount = own.length;
  out.ownPlaylistSongs = own.reduce((s, p) => s + trackCount(p), 0);
  out.biggestPlaylists = [...own]
    .sort((a, b) => trackCount(b) - trackCount(a))
    .slice(0, 50)
    .map((p) => ({ ...p, trackCount: trackCount(p) }));

  return out;
}
