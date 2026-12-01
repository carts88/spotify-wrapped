// Spotify Authorization Code + PKCE flow — runs entirely in the browser, no secret needed.
const SCOPES = [
  'user-top-read',
  'user-read-recently-played',
  'user-library-read', // liked songs, saved albums and podcasts
  'user-follow-read', // followed artists
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const KEY = 'wrapped_tokens';

export const CLIENT_ID =
  import.meta.env.VITE_SPOTIFY_CLIENT_ID || localStorage.getItem('wrapped_client_id') || '';

export function setClientId(id) {
  localStorage.setItem('wrapped_client_id', id.trim());
}
export const REDIRECT_URI =
  import.meta.env.VITE_SPOTIFY_REDIRECT_URI || `${window.location.origin}/`;

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const vals = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(vals, (v) => chars[v % chars.length]).join('');
}

export async function login() {
  const verifier = randomString(64);
  const state = randomString(16);
  const challenge = b64url(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  );
  sessionStorage.setItem('pkce_verifier', verifier);
  sessionStorage.setItem('pkce_state', state);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  });
  window.location.href = `https://accounts.spotify.com/authorize?${params}`;
}

function saveTokens(data) {
  const prev = loadTokens() || {};
  const tokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || prev.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
    scope: data.scope ?? prev.scope ?? '',
  };
  localStorage.setItem(KEY, JSON.stringify(tokens));
  return tokens;
}

function loadTokens() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

/** True if the current login granted every scope listed. Logins from before a scope was added return false. */
export function hasScopes(...needed) {
  const granted = new Set((loadTokens()?.scope || '').split(' '));
  return needed.every((s) => granted.has(s));
}

export function logout() {
  localStorage.removeItem(KEY);
}

async function postToken(body) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.error || 'Token request failed');
  return saveTokens(data);
}

// Guard against React StrictMode running the exchange twice (codes are single-use).
let exchangePromise = null;

/** Handles the ?code= redirect if present. Returns true if logged in afterwards. */
export async function handleRedirect() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const error = params.get('error');
  if (error) {
    window.history.replaceState({}, '', window.location.pathname);
    throw new Error(`Spotify login failed: ${error}`);
  }
  if (!code) return !!loadTokens();

  if (!exchangePromise) {
    if (params.get('state') !== sessionStorage.getItem('pkce_state')) {
      throw new Error('Login state mismatch — please try again.');
    }
    exchangePromise = postToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: sessionStorage.getItem('pkce_verifier'),
    }).finally(() => {
      window.history.replaceState({}, '', window.location.pathname);
      sessionStorage.removeItem('pkce_verifier');
      sessionStorage.removeItem('pkce_state');
    });
  }
  await exchangePromise;
  return true;
}

export async function getAccessToken() {
  const t = loadTokens();
  if (!t) return null;
  if (Date.now() < t.expires_at) return t.access_token;
  if (!t.refresh_token) return null;
  const fresh = await postToken({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
  return fresh.access_token;
}
