import { useEffect, useMemo, useState } from 'react';
import { CLIENT_ID, REDIRECT_URI, handleRedirect, login, logout, setClientId } from './auth.js';
import { getMe, getRecentlyPlayed, getTopArtists, getTopTracks } from './api.js';
import { summarize, topGenres } from './stats.js';

const RANGES = [
  { id: 'short_term', label: 'Last 4 weeks' },
  { id: 'medium_term', label: 'Last 6 months' },
  { id: 'long_term', label: 'Last 12 months' },
];

const img = (images, size = 'small') =>
  images?.length ? images[size === 'large' ? 0 : images.length > 1 ? images.length - 2 : 0].url : null;

export default function App() {
  const [status, setStatus] = useState('loading'); // loading | setup | login | ready | error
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

  if (status === 'loading') return <Center><div className="spinner" /></Center>;
  if (status === 'setup') return <Setup />;
  if (status === 'login') return <Login error={error} />;
  return <Wrapped onLogout={() => { logout(); setStatus('login'); }} />;
}

function Center({ children }) {
  return <main className="center">{children}</main>;
}

function Setup() {
  const [id, setId] = useState('');
  return (
    <Center>
      <div className="panel">
        <h1 className="logo">Wrapped<span>Anytime</span></h1>
        <p>To get started, create a free app on the{' '}
          <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Spotify Developer Dashboard</a>{' '}
          and add this Redirect URI:</p>
        <code className="uri">{REDIRECT_URI}</code>
        <p>Then paste the app's Client ID here:</p>
        <form onSubmit={(e) => { e.preventDefault(); if (id.trim()) { setClientId(id); location.reload(); } }}>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Client ID" />
          <button className="btn" type="submit">Save</button>
        </form>
      </div>
    </Center>
  );
}

function Login({ error }) {
  return (
    <Center>
      <div className="panel">
        <h1 className="logo">Wrapped<span>Anytime</span></h1>
        <p className="lede">Your year in music, without waiting until December.</p>
        {error && <p className="error">{error}</p>}
        <button className="btn" onClick={login}>Log in with Spotify</button>
      </div>
    </Center>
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
    if (cache[range]) return;
    Promise.all([getTopArtists(range), getTopTracks(range)])
      .then(([artists, tracks]) => setCache((c) => ({ ...c, [range]: { artists, tracks } })))
      .catch((e) => setError(e.message));
  }, [range, cache]);

  const data = cache[range];
  const stats = useMemo(
    () => (data ? summarize(data.tracks, data.artists, recent) : null),
    [data, recent]
  );
  const genres = useMemo(() => (data ? topGenres(data.artists) : []), [data]);

  return (
    <div className="app">
      <header>
        <h1 className="logo small">Wrapped<span>Anytime</span></h1>
        <div className="user">
          {me && <span>{me.display_name}</span>}
          <button className="link" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <nav className="tabs">
        {RANGES.map((r) => (
          <button key={r.id} className={r.id === range ? 'active' : ''} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </nav>

      {error && <p className="error">{error}</p>}
      {!data && !error && <Center><div className="spinner" /></Center>}

      {data && (
        <>
          {data.tracks.length === 0 && data.artists.length === 0 ? (
            <p className="muted">Not enough listening history for this period yet — try a longer range.</p>
          ) : (
            <>
              <Hero artist={data.artists[0]} track={data.tracks[0]} />
              <Stats stats={stats} />
              <div className="grid">
                <TopList title="Top Artists" items={data.artists} render={(a) => ({
                  image: img(a.images), title: a.name, sub: a.genres?.slice(0, 2).join(', '), url: a.external_urls?.spotify,
                })} />
                <TopList title="Top Songs" items={data.tracks} render={(t) => ({
                  image: img(t.album?.images), title: t.name, sub: t.artists.map((a) => a.name).join(', '), url: t.external_urls?.spotify,
                })} />
              </div>
              {genres.length > 0 && <Genres genres={genres} />}
            </>
          )}
          {stats?.onRepeat && <OnRepeat {...stats.onRepeat} since={stats.recentSince} minutes={stats.recentMinutes} />}
        </>
      )}

      <footer>Data from the Spotify Web API. Spotify calculates "Last 12 months" from roughly the past year of history.</footer>
    </div>
  );
}

function Hero({ artist, track }) {
  return (
    <section className="hero">
      {artist && (
        <a className="hero-card" href={artist.external_urls?.spotify} target="_blank" rel="noreferrer">
          {img(artist.images, 'large') && <img src={img(artist.images, 'large')} alt="" />}
          <div className="hero-text">
            <span className="eyebrow">Your top artist</span>
            <strong>{artist.name}</strong>
          </div>
        </a>
      )}
      {track && (
        <a className="hero-card alt" href={track.external_urls?.spotify} target="_blank" rel="noreferrer">
          {img(track.album?.images, 'large') && <img src={img(track.album?.images, 'large')} alt="" />}
          <div className="hero-text">
            <span className="eyebrow">Your top song</span>
            <strong>{track.name}</strong>
            <span>{track.artists.map((a) => a.name).join(', ')}</span>
          </div>
        </a>
      )}
    </section>
  );
}

function Stats({ stats }) {
  const cards = [
    stats.topGenre && ['Top genre', stats.topGenre],
    ['Artists in your top 50 songs', stats.uniqueArtists],
    stats.decade && ['Favorite decade', stats.decade],
    stats.avgLength && ['Avg. song length', stats.avgLength],
    stats.mainstream != null && ['Mainstream score', `${stats.mainstream}/100`],
  ].filter(Boolean);
  return (
    <section className="stats">
      {cards.map(([label, value]) => (
        <div className="stat" key={label}>
          <span className="value">{value}</span>
          <span className="label">{label}</span>
        </div>
      ))}
    </section>
  );
}

function TopList({ title, items, render }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, 10);
  return (
    <section className="card">
      <h2>{title}</h2>
      <ol className="list">
        {shown.map((item, i) => {
          const r = render(item);
          return (
            <li key={item.id}>
              <span className="rank">{i + 1}</span>
              {r.image ? <img src={r.image} alt="" /> : <div className="ph" />}
              <a href={r.url} target="_blank" rel="noreferrer" className="meta">
                <span className="title">{r.title}</span>
                {r.sub && <span className="sub">{r.sub}</span>}
              </a>
            </li>
          );
        })}
      </ol>
      {items.length > 10 && (
        <button className="link" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show less' : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

function Genres({ genres }) {
  return (
    <section className="card">
      <h2>Top Genres</h2>
      {genres.map((g) => (
        <div className="bar-row" key={g.name}>
          <span className="bar-label">{g.name}</span>
          <div className="bar"><div style={{ width: `${Math.max(g.pct * 100, 4)}%` }} /></div>
        </div>
      ))}
    </section>
  );
}

function OnRepeat({ track, count, since, minutes }) {
  return (
    <section className="card repeat">
      <h2>Right now</h2>
      <p>
        Since {since.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} you've played{' '}
        <strong>{minutes} minutes</strong> across your last 50 plays, and{' '}
        <strong>{track.name}</strong> by {track.artists[0]?.name} is on repeat ({count} plays).
      </p>
    </section>
  );
}
