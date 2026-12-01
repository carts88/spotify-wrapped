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
