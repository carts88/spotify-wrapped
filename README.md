# Wrapped Anytime

A small React (Vite) app that shows your Spotify "Wrapped"-style stats whenever you want:
for the last 4 weeks, last 6 months, or last 12 months.

## Setup

1. Go to https://developer.spotify.com/dashboard and **Create app**.
   - Redirect URI: `http://127.0.0.1:5173/` (Spotify doesn't accept `localhost`)
   - API: **Web API**
2. Under **User Management**, add the email of your Spotify account. Apps in development mode only work for listed users.
3. Copy the app's **Client ID**. Either put it in `.env` (see `.env.example`) or paste it into the app when it asks.
4. Run:

   ```bash
   npm install
   npm run dev
   ```

5. Open http://127.0.0.1:5173/ and log in.

No client secret or backend is needed. Login uses the PKCE flow, and the tokens are kept in your browser's localStorage.

## What it shows
- Top artist and top song, with up to your top 100 of each
- Top genres (weighted by artist rank)
- Favorite decade, oldest and newest song, average song length, share of explicit songs, how many of your top songs are by your top artist, "mainstream score", number of distinct artists
- "Right now": minutes played and the song on repeat in your last 50 plays

- **Listening time**: total minutes, hours and days of music, per year and per month, your top artists and songs ranked by time played, listening by hour of day and day of week, your longest streak and the first song in your history. With Extended streaming history it also shows your skip rate, most-skipped songs, shuffle and offline share, devices and countries.
- **Library**: how many songs you've liked and how many hours that is, your first and latest liked song, likes per year, liked songs by release decade, the artists you've liked most songs by, saved albums, podcasts, followed artists, top artists you don't follow, and your playlists.

If you logged in before the Library tab existed, it asks you to log in again so Spotify can grant the extra permissions.

### Listening time

Spotify's Web API doesn't share total listening time, but its data export does. To use the **Listening time** tab:

1. In your [Spotify privacy settings](https://www.spotify.com/account/privacy/), request **Extended streaming history** (covers your whole account, takes up to 30 days) or **Account data** (covers the past year, takes about 5 days).
2. When your data arrives, unzip it and select the JSON files in the Listening time tab. You can select all of them, since files that aren't listening history are ignored.

The files are read in your browser and never uploaded. Only a small summary is saved, in localStorage. If you load both export types, plays that appear in both are only counted once. Before you import, the tab shows minutes from your last 50 plays.
