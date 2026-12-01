import { getAccessToken, logout } from './auth.js';

async function spotify(path) {
  const token = await getAccessToken();
  if (!token) throw new Error('Not logged in');
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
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
export const getTopArtists = (range) =>
  spotify(`/me/top/artists?time_range=${range}&limit=50`).then((d) => d.items || []);
export const getTopTracks = (range) =>
  spotify(`/me/top/tracks?time_range=${range}&limit=50`).then((d) => d.items || []);
export const getRecentlyPlayed = () =>
  spotify('/me/player/recently-played?limit=50').then((d) => d.items || []);
