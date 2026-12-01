// Total listening time from Spotify's "Download your data" export.
//
// The Web API has no endpoint for lifetime listening time, but the privacy export does:
// every play comes with how many milliseconds were actually played. Two formats exist:
//
//  - Account data (arrives in ~5 days, covers the last year):
//      StreamingHistory_music_*.json   { endTime, artistName, trackName, msPlayed }
//      StreamingHistory_podcast_*.json { endTime, podcastName, episodeName, msPlayed }
//      (older exports: StreamingHistory*.json with music and podcasts mixed)
//  - Extended streaming history (arrives in up to 30 days, covers the account's lifetime):
//      Streaming_History_Audio_*.json / endsong_*.json
//      { ts, ms_played, master_metadata_track_name, master_metadata_album_artist_name,
//        spotify_track_uri, episode_name, episode_show_name, audiobook_title, ... }
//
// Files are parsed in the browser. Only a compact summary is kept (in localStorage).

const KEY = 'wrapped_history';
const STREAM_MS = 30_000; // Spotify counts a play as a stream after 30 seconds
const TOP_N = 50;

/** Turns one raw export entry into { t, ms, kind, name, artist, uri }, or null to skip it. */
function normalize(e) {
  if ('ts' in e && 'ms_played' in e) {
    const base = { t: Date.parse(e.ts), ms: e.ms_played };
    if (e.master_metadata_track_name) {
      return {
        ...base,
        kind: 'music',
        name: e.master_metadata_track_name,
        artist: e.master_metadata_album_artist_name || 'Unknown artist',
        uri: e.spotify_track_uri || null,
      };
    }
    if (e.episode_name) return { ...base, kind: 'podcast', name: e.episode_name, artist: e.episode_show_name };
    if (e.audiobook_title) return { ...base, kind: 'audiobook', name: e.audiobook_title };
    return null; // e.g. local files or plays with no metadata
  }
  if ('endTime' in e && 'msPlayed' in e) {
    // endTime is UTC, "YYYY-MM-DD HH:MM"
    const base = { t: Date.parse(`${e.endTime.replace(' ', 'T')}Z`), ms: e.msPlayed };
    if ('podcastName' in e) return { ...base, kind: 'podcast', name: e.episodeName, artist: e.podcastName };
    if (e.trackName) return { ...base, kind: 'music', name: e.trackName, artist: e.artistName || 'Unknown artist' };
    return null;
  }
  return undefined; // not a streaming-history entry at all
}

/** Reads the selected export files. Returns { summary, used, skipped }. */
export async function importHistory(fileList) {
  const seen = new Set();
  const plays = [];
  const used = [];
  const skipped = [];

  for (const file of fileList) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      skipped.push(file.name);
      continue;
    }
    if (!Array.isArray(data) || (data.length && normalize(data[0]) === undefined)) {
      skipped.push(file.name); // a JSON file from the export that isn't listening history
      continue;
    }
    used.push(file.name);
    for (const raw of data) {
      const p = normalize(raw);
      if (!p || !Number.isFinite(p.t) || !(p.ms > 0)) continue;
      // Both export formats can be uploaded together; drop the overlap (endTime is minute precision).
      const key = `${Math.floor(p.t / 60000)}|${p.name}|${p.ms}`;
      if (seen.has(key)) continue;
      seen.add(key);
      plays.push(p);
    }
  }

  if (!plays.length) {
    throw new Error(
      used.length
        ? 'Those files had no plays in them.'
        : "None of those files look like Spotify listening history. Pick the StreamingHistory / Streaming_History_Audio JSON files from your export."
    );
  }

  const summary = summarize(plays);
  summary.files = used.length;
  summary.importedAt = Date.now();
  return { summary, used, skipped };
}

function newBucket() {
  return {
    ms: 0, musicMs: 0, podcastMs: 0, audiobookMs: 0, streams: 0,
    first: Infinity, last: -Infinity,
    artists: new Map(), tracks: new Map(), days: new Map(), parts: new Map(),
  };
}

const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function add(b, p, d, part) {
  b.ms += p.ms;
  b[`${p.kind}Ms`] += p.ms;
  b.first = Math.min(b.first, p.t);
  b.last = Math.max(b.last, p.t);
  b.parts.set(part, (b.parts.get(part) || 0) + (p.kind === 'music' ? p.ms : 0));
  if (p.kind !== 'music') return;

  const stream = p.ms >= STREAM_MS ? 1 : 0;
  b.streams += stream;
  const day = dayKey(d);
  b.days.set(day, (b.days.get(day) || 0) + p.ms);

  const a = b.artists.get(p.artist) || { name: p.artist, ms: 0, plays: 0 };
  a.ms += p.ms;
  a.plays += stream;
  b.artists.set(p.artist, a);

  const tk = `${p.name}\u0000${p.artist}`;
  const t = b.tracks.get(tk) || { name: p.name, artist: p.artist, ms: 0, plays: 0, uri: null };
  t.ms += p.ms;
  t.plays += stream;
  t.uri ||= p.uri;
  b.tracks.set(tk, t);
}

const top = (map) =>
  [...map.values()].sort((a, b) => b.ms - a.ms).slice(0, TOP_N);

function finish(b, partKeys) {
  let topDay = null;
  for (const [date, ms] of b.days) if (!topDay || ms > topDay.ms) topDay = { date, ms };
  return {
    ms: b.musicMs,
    podcastMs: b.podcastMs,
    audiobookMs: b.audiobookMs,
    streams: b.streams,
    first: b.first,
    last: b.last,
    uniqueArtists: b.artists.size,
    uniqueTracks: b.tracks.size,
    activeDays: b.days.size,
    topDay,
    topArtists: top(b.artists),
    topTracks: top(b.tracks),
    // music ms per month (for a year) or per year (for all time)
    breakdown: partKeys.map((k) => ({ key: k, ms: b.parts.get(k) || 0 })),
  };
}

function summarize(plays) {
  const all = newBucket();
  const years = new Map();
  for (const p of plays) {
    const d = new Date(p.t);
    const y = d.getFullYear();
    if (!years.has(y)) years.set(y, newBucket());
    add(all, p, d, y);
    add(years.get(y), p, d, d.getMonth());
  }
  const yearKeys = [...years.keys()].sort((a, b) => a - b);
  const months = Array.from({ length: 12 }, (_, i) => i);
  return {
    all: finish(all, yearKeys),
    years: Object.fromEntries(yearKeys.map((y) => [y, finish(years.get(y), months)])),
  };
}

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/** Returns false if the browser refused to store it (the summary still works for this session). */
export function saveHistory(summary) {
  try {
    localStorage.setItem(KEY, JSON.stringify(summary));
    return true;
  } catch {
    return false;
  }
}

export function clearHistory() {
  localStorage.removeItem(KEY);
}
