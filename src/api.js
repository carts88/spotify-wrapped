import { getAccessToken, logout } from './auth.js';

const API = 'https://api.spotify.com/v1';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function spotify(path, retries = 3) {
  const token = await getAccessToken();
  if (!token) throw new Error('Not logged in');
  const res = await fetch(path.startsWith('http') ? path : `${API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 429 && retries > 0) {
    // Rate limited: Spotify says how many seconds to wait.
    await wait((Number(res.headers.get('Retry-After')) || 2) * 1000);
    return spotify(path, retries - 1);
  }
  if (res.status === 401) {
    logout();
    throw new Error('Session expired — please log in again.');
  }
  if (res.status === 403) {
    throw new Error(
      'Spotify refused the request (403). In development mode, your Spotify account must be added under "User Management" in the app dashboard.'
    );
  }
  if (!res.ok) throw new Error(`Spotify API error ${res.status}`);
  return res.json();
}

export const getMe = () => spotify('/me');

/** Top items 1–50, plus 51–100 when Spotify has them. */
async function getTop(type, range) {
  const url = (offset) => `/me/top/${type}?time_range=${range}&limit=50&offset=${offset}`;
  const first = (await spotify(url(0))).items || [];
  if (first.length < 50) return first;
  const more = await spotify(url(50)).then((d) => d.items || [], () => []);
  const seen = new Set(first.map((i) => i.id));
  return [...first, ...more.filter((i) => !seen.has(i.id))];
}
export const getTopArtists = (range) => getTop('artists', range);
export const getTopTracks = (range) => getTop('tracks', range);

export const getRecentlyPlayed = () =>
  spotify('/me/player/recently-played?limit=50').then((d) => d.items || []);

/**
 * Every item of an offset-paginated list (50 per page). Pages after the first are fetched a few at a
 * time. onProgress(loaded, total) is called as pages arrive.
 */
async function getAllPages(path, onProgress) {
  const sep = path.includes('?') ? '&' : '?';
  const page = (offset) => spotify(`${path}${sep}limit=50&offset=${offset}`);
  const first = await page(0);
  const items = [...(first.items || [])];
  const total = first.total ?? items.length;
  onProgress?.(items.length, total);
  const offsets = [];
  for (let o = 50; o < total; o += 50) offsets.push(o);
  for (let i = 0; i < offsets.length; i += 5) {
    const pages = await Promise.all(offsets.slice(i, i + 5).map(page));
    for (const p of pages) items.push(...(p.items || []));
    onProgress?.(items.length, total);
  }
  return items.filter(Boolean);
}

/** Total count of a saved-items list, without fetching the items. */
const countOf = (path) => spotify(`${path}?limit=1`).then((d) => d.total ?? 0);

export const getLikedSongs = (onProgress) => getAllPages('/me/tracks', onProgress);
export const getPlaylists = () => getAllPages('/me/playlists');
export const countSavedAlbums = () => countOf('/me/albums');
export const countSavedShows = () => countOf('/me/shows');

/** Followed artists use cursor pagination rather than offsets. */
export async function getFollowedArtists() {
  const out = [];
  let next = '/me/following?type=artist&limit=50';
  while (next) {
    const { artists } = await spotify(next);
    out.push(...(artists?.items || []));
    next = artists?.next || null;
  }
  return out;
}
