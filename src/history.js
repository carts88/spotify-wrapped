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
//        spotify_track_uri, episode_name, episode_show_name, audiobook_title,
//        platform, conn_country, reason_start, reason_end, shuffle, skipped, offline, ... }
//    Only this format has the "habits" fields (skips, shuffle, device, country, offline).
//
// Files are parsed in the browser. Only a compact summary is kept (in localStorage).

const KEY = 'wrapped_history';
const STREAM_MS = 30_000; // Spotify counts a play as a stream after 30 seconds
const TOP_N = 50;
const TOP_SKIPPED = 20;

/** Groups Spotify's raw platform strings ("iOS 17.1 (iPhone15,2)", "Partner sonos_...") into device names. */
const PLATFORMS = [
  [/iphone|ipad|ios/i, 'iPhone / iPad'],
  [/android.*(tv|tablet)|tv|tizen|webos|roku|fire_?tv|vizio|samsung_tv|lg_tv/i, 'TV'],
  [/android/i, 'Android'],
  [/playstation|ps4|ps5/i, 'PlayStation'],
  [/xbox/i, 'Xbox'],
  [/sonos/i, 'Sonos'],
  [/cast|google_home|nest/i, 'Google Cast / Nest'],
  [/alexa|amazon|echo/i, 'Alexa'],
  [/car|auto|tesla|carplay/i, 'Car'],
  [/watch|wear/i, 'Watch'],
  [/web_player|web player|browser|chrome|firefox|safari|edge/i, 'Web player'],
  [/windows/i, 'Windows'],
  [/os ?x|macos|mac/i, 'Mac'],
  [/linux/i, 'Linux'],
];
const platformName = (raw) => (raw ? PLATFORMS.find(([re]) => re.test(raw))?.[1] || 'Other' : null);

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
        ext: {
          skipped: e.skipped === true || e.reason_end === 'fwdbtn',
          shuffle: e.shuffle === true,
          offline: e.offline === true,
          platform: platformName(e.platform),
          country: e.conn_country && e.conn_country !== 'ZZ' ? e.conn_country : null,
        },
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
    hours: Array(24).fill(0), weekdays: Array(7).fill(0), firstPlay: null,
    // habits, from extended history only
    extPlays: 0, extMs: 0, skips: 0, shufflePlays: 0, offlineMs: 0,
    platforms: new Map(), countries: new Map(),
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
  b.hours[d.getHours()] += p.ms;
  b.weekdays[d.getDay()] += p.ms;
  if (stream && (!b.firstPlay || p.t < b.firstPlay.t)) {
    b.firstPlay = { t: p.t, name: p.name, artist: p.artist, uri: p.uri || null };
  }

  if (p.ext) {
    b.extPlays++;
    b.extMs += p.ms;
    b.skips += p.ext.skipped ? 1 : 0;
    b.shufflePlays += p.ext.shuffle ? 1 : 0;
    b.offlineMs += p.ext.offline ? p.ms : 0;
    if (p.ext.platform) b.platforms.set(p.ext.platform, (b.platforms.get(p.ext.platform) || 0) + p.ms);
    if (p.ext.country) b.countries.set(p.ext.country, (b.countries.get(p.ext.country) || 0) + p.ms);
  }

  const a = b.artists.get(p.artist) || { name: p.artist, ms: 0, plays: 0 };
  a.ms += p.ms;
  a.plays += stream;
  b.artists.set(p.artist, a);

  const tk = `${p.name}\u0000${p.artist}`;
  const t = b.tracks.get(tk) || { name: p.name, artist: p.artist, ms: 0, plays: 0, starts: 0, skips: 0, uri: null };
  t.ms += p.ms;
  t.plays += stream;
  t.starts++;
  t.skips += p.ext?.skipped ? 1 : 0;
  t.uri ||= p.uri;
  b.tracks.set(tk, t);
}

const top = (map) =>
  [...map.values()].sort((a, b) => b.ms - a.ms).slice(0, TOP_N).map(({ starts: _starts, skips: _skips, ...rest }) => rest);

/** Map of name → ms as [{ name, ms }], largest first. */
const ranked = (map) => [...map].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms);

/** Most consecutive calendar days with at least one play, and the day it ended. */
function longestStreak(dayKeys) {
  const days = dayKeys
    .map((k) => {
      const [y, m, d] = k.split('-').map(Number);
      return Date.UTC(y, m - 1, d);
    })
    .sort((a, b) => a - b);
  let best = { days: 0, end: null };
  let run = 0;
  days.forEach((t, i) => {
    run = i > 0 && t - days[i - 1] === 86_400_000 ? run + 1 : 1;
    if (run > best.days) best = { days: run, end: t };
  });
  return best;
}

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
    hours: b.hours,
    weekdays: b.weekdays, // 0 = Sunday
    streak: longestStreak([...b.days.keys()]),
    firstPlay: b.firstPlay,
    habits: b.extPlays
      ? {
          plays: b.extPlays,
          skipRate: b.skips / b.extPlays,
          shuffleRate: b.shufflePlays / b.extPlays,
          offlineRate: b.offlineMs / b.extMs,
          platforms: ranked(b.platforms),
          countries: ranked(b.countries),
          mostSkipped: [...b.tracks.values()]
            .filter((t) => t.skips >= 2)
            .sort((x, y) => y.skips - x.skips || x.starts - y.starts)
            .slice(0, TOP_SKIPPED)
            .map(({ name, artist, uri, skips, starts }) => ({ name, artist, uri, skips, starts })),
        }
      : null,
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
