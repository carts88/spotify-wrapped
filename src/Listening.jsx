import { useEffect, useRef, useState } from 'react';
import { clearHistory, importHistory, loadHistory, saveHistory } from './history.js';
import { BarChart } from '@/components/BarChart';
import { BarList } from '@/components/BarList';
import { RankedList } from '@/components/RankedList';
import { StatBand } from '@/components/StatBand';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const DAY = 86_400_000;

const num = (n) => Math.round(n).toLocaleString();
const mins = (ms) => num(ms / 60000);
const minutes = (ms) => `${mins(ms)} minutes`;
const pct = (r) => `${Math.round(r * 100)}%`;
const hourLabel = (h) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
const countryName = (code) => {
  try {
    return new Intl.DisplayNames(undefined, { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
};
const peakIndex = (arr) => arr.reduce((best, v, i) => (v > arr[best] ? i : best), 0);
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const trackUrl = (uri) => (uri?.startsWith('spotify:track:') ? `https://open.spotify.com/track/${uri.slice(14)}` : null);

export default function ListeningTime({ recentMinutes, recentSince }) {
  const [summary, setSummary] = useState(loadHistory);
  const [year, setYear] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function onFiles(files) {
    if (!files?.length) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { summary, used, skipped } = await importHistory(files);
      const saved = saveHistory(summary);
      setSummary(summary);
      setYear('all');
      setNotice(
        [
          `Imported ${used.length} file${used.length === 1 ? '' : 's'}.`,
          skipped.length && `Ignored ${skipped.length} that weren't listening history.`,
          !saved && "Your browser couldn't save this, so you'll need to import again next visit.",
        ]
          .filter(Boolean)
          .join(' ')
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const errorAlert = error && (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );

  if (!summary) {
    return (
      <>
        <section className="flex max-w-2xl flex-col gap-5">
          <h2 className="text-display text-4xl sm:text-5xl">How much have you listened?</h2>
          <p className="text-lg text-muted-foreground">
            Spotify only shares your total listening time through its data export, so this takes a one-time request.
          </p>
          <ol className="flex flex-col gap-4">
            <Step n={1}>
              Open your{' '}
              <a className="underline underline-offset-4" href="https://www.spotify.com/account/privacy/" target="_blank" rel="noreferrer">
                Spotify privacy settings
              </a>{' '}
              and request <strong>Extended streaming history</strong> (your whole account, arrives within 30 days) or{' '}
              <strong>Account data</strong> (the past year only, arrives within about 5 days).
            </Step>
            <Step n={2}>Confirm the request in the email Spotify sends you.</Step>
            <Step n={3}>
              When your data arrives, unzip it and choose the JSON files below. You can select every file in the
              folder. Anything that isn't listening history is skipped.
            </Step>
          </ol>
        </section>
        <DropZone busy={busy} onFiles={onFiles} />
        {errorAlert}
        {recentMinutes != null && (
          <p className="max-w-2xl border-t pt-5 text-muted-foreground">
            In the meantime: since {recentSince.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}{' '}
            you've played <strong className="text-foreground">{recentMinutes} minutes</strong> of music. That's all
            the live Spotify API can see, your last 50 plays.
          </p>
        )}
      </>
    );
  }

  const years = Object.keys(summary.years).sort((a, b) => b - a);
  const s = year === 'all' ? summary.all : summary.years[year];
  const spanDays = Math.max(1, Math.round((s.last - s.first) / DAY) + 1);

  const stats = [
    ['Hours', num(s.ms / 3_600_000)],
    ['Plays of 30 seconds or more', num(s.streams)],
    ['Minutes on an average day', mins(s.ms / spanDays)],
    ['Days you listened', num(s.activeDays)],
    s.streak?.days > 1 && [`Days in a row, your longest streak, ending ${fmtDate(s.streak.end + DAY / 2)}`, num(s.streak.days)],
    s.topDay && [`Minutes on your biggest day, ${fmtDate(new Date(`${s.topDay.date}T12:00`))}`, mins(s.topDay.ms)],
    s.hours && ['Your busiest hour', hourLabel(peakIndex(s.hours))],
    s.weekdays && ['Your busiest day of the week', WEEKDAYS[peakIndex(s.weekdays)]],
    ['Artists', num(s.uniqueArtists)],
    ['Songs', num(s.uniqueTracks)],
    s.podcastMs > 0 && ['Podcast minutes', mins(s.podcastMs)],
    s.audiobookMs > 0 && ['Audiobook minutes', mins(s.audiobookMs)],
  ].filter(Boolean);

  return (
    <>
      {notice && (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {years.length > 1 && (
        <ToggleGroup
          type="single"
          variant="outline"
          value={year}
          onValueChange={(v) => v && setYear(v)}
          aria-label="Year"
          className="flex-wrap"
        >
          {['all', ...years].map((y) => (
            <ToggleGroupItem key={y} value={y} className="data-[state=on]:border-primary">
              {y === 'all' ? 'All time' : y}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      <section className="flex flex-col gap-3">
        <p className="text-xl text-muted-foreground sm:text-2xl">
          {year === 'all' ? "In total, you've listened to" : `In ${year}, you listened to`}
        </p>
        <p className="w-fit pb-[0.06em] text-display text-[clamp(4.5rem,17vw,10rem)] tracking-[-0.05em] text-brand-gradient tabular-nums">
          <CountUp value={Math.round(s.ms / 60000)} />
        </p>
        <p className="text-2xl font-semibold tracking-tight sm:text-3xl">minutes of music.</p>
        <p className="text-lg text-muted-foreground">
          That's about {(s.ms / DAY).toFixed(1)} days without a break, between {fmtDate(s.first)} and{' '}
          {fmtDate(s.last)}.
        </p>
      </section>

      <StatBand stats={stats} />

      {s.breakdown.length > 1 && (
        <BarChart
          title={year === 'all' ? 'Minutes per year' : 'Minutes per month'}
          description={year === 'all' ? 'Choose a year to see it month by month.' : null}
          bars={s.breakdown.map((b) => ({
            key: String(b.key),
            label: year === 'all' ? String(b.key) : MONTHS[b.key],
            value: b.ms,
          }))}
          format={minutes}
          short={mins}
          onSelect={year === 'all' ? setYear : null}
        />
      )}

      {s.hours && (
        <div className="grid gap-6 lg:grid-cols-2">
          <BarChart
            title="When in the day"
            bars={s.hours.map((ms, h) => ({
              key: String(h),
              label: hourLabel(h),
              tick: h % 6 === 0 ? hourLabel(h) : '',
              value: ms,
            }))}
            format={minutes}
            short={mins}
          />
          <BarChart
            title="Which day of the week"
            bars={WEEK_ORDER.map((d) => ({
              key: String(d),
              label: WEEKDAYS[d],
              tick: WEEKDAYS[d].slice(0, 3),
              value: s.weekdays[d],
            }))}
            format={minutes}
            short={mins}
          />
        </div>
      )}

      {s.firstPlay && <FirstPlay play={s.firstPlay} year={year} />}

      <div className="grid gap-6 md:grid-cols-2">
        <RankedList
          title="Artists by time"
          items={s.topArtists}
          render={(a) => ({ key: a.name, title: a.name, time: `${mins(a.ms)} min`, detail: `${num(a.plays)} plays` })}
        />
        <RankedList
          title="Songs by time"
          items={s.topTracks}
          render={(t) => ({
            key: `${t.name}|${t.artist}`,
            title: t.name,
            sub: t.artist,
            url: trackUrl(t.uri),
            time: `${mins(t.ms)} min`,
            detail: `${num(t.plays)} plays`,
          })}
        />
      </div>

      {s.habits ? (
        <Habits habits={s.habits} />
      ) : (
        <p className="max-w-2xl text-sm text-muted-foreground">
          {s.hours
            ? 'Skip, shuffle, device and country stats need the Extended streaming history export, which has more detail than Account data.'
            : 'Import your files again to see when you listen, your streaks, skips, shuffle and devices. This summary was saved by an older version of the app.'}
        </p>
      )}

      <section className="flex flex-col gap-4 border-t pt-5">
        <p className="max-w-2xl text-sm text-muted-foreground">
          From {summary.files} exported file{summary.files === 1 ? '' : 's'}, imported{' '}
          {new Date(summary.importedAt).toLocaleDateString()}. Spotify's export only runs up to the day you requested
          it, so request a new one and import it again to update these numbers.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <FilePicker busy={busy} onFiles={onFiles} variant="outline">
            Import a newer export
          </FilePicker>
          <Button
            variant="ghost"
            onClick={() => {
              clearHistory();
              setSummary(null);
              setNotice('');
            }}
          >
            Remove imported data
          </Button>
        </div>
        {errorAlert}
      </section>
    </>
  );
}

function Step({ n, children }) {
  return (
    <li className="grid grid-cols-[1.5rem_1fr] gap-3">
      <span className="text-figure text-xl leading-7 text-primary">{n}</span>
      <span className="leading-7 text-muted-foreground [&_strong]:text-foreground">{children}</span>
    </li>
  );
}

/** Counts up to `value` once when it first shows or changes. Skipped when reduced motion is preferred. */
function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value);
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 1100);
      setShown(Math.round(value * (1 - (1 - p) ** 4)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden>{shown.toLocaleString()}</span>
      <span className="sr-only">{value.toLocaleString()}</span>
    </>
  );
}

function FilePicker({ busy, onFiles, children, ...buttonProps }) {
  const input = useRef(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        onChange={(e) => {
          onFiles([...e.target.files]);
          e.target.value = '';
        }}
      />
      <Button disabled={busy} onClick={() => input.current.click()} {...buttonProps}>
        {busy ? 'Reading files…' : children}
      </Button>
    </>
  );
}

function DropZone({ busy, onFiles }) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={cn(
        'flex max-w-2xl flex-wrap items-center gap-4 rounded-md border-2 border-dashed border-input p-5 text-sm text-muted-foreground transition-colors',
        over && 'border-primary bg-card'
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles([...e.dataTransfer.files]);
      }}
    >
      <FilePicker busy={busy} onFiles={onFiles} size="lg">
        Choose export files
      </FilePicker>
      <span>or drop them here. They're read in your browser and never uploaded.</span>
    </div>
  );
}

function FirstPlay({ play, year }) {
  const url = trackUrl(play.uri);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{year === 'all' ? 'The first song in your history' : `Your first song of ${year}`}</CardTitle>
      </CardHeader>
      <CardContent className="text-base text-muted-foreground">
        On {fmtDate(play.t)} you played{' '}
        {url ? (
          <a className="font-semibold text-foreground underline underline-offset-4" href={url} target="_blank" rel="noreferrer">
            {play.name}
          </a>
        ) : (
          <strong className="text-foreground">{play.name}</strong>
        )}{' '}
        by {play.artist}.
      </CardContent>
    </Card>
  );
}

/** Skips, shuffle, devices and countries. Only the Extended streaming history export has these. */
function Habits({ habits: h }) {
  const deviceTotal = h.platforms.reduce((sum, p) => sum + p.ms, 0) || 1;
  const countryTotal = h.countries.reduce((sum, c) => sum + c.ms, 0) || 1;
  return (
    <section className="flex flex-col gap-6 border-t pt-6">
      <h2 className="text-display text-3xl sm:text-4xl">How you listen</h2>
      <StatBand
        stats={[
          ['Songs you skipped', pct(h.skipRate)],
          ['Songs played on shuffle', pct(h.shuffleRate)],
          ['Listening done offline', pct(h.offlineRate)],
          h.countries.length > 0 && ['Countries you listened in', num(h.countries.length)],
          h.platforms[0] && ['Your main device', h.platforms[0].name],
        ].filter(Boolean)}
      />
      <div className="grid gap-6 md:grid-cols-2">
        {h.platforms.length > 0 && (
          <BarList
            title="Devices"
            description="Share of your music time on each kind of device."
            items={h.platforms.map((p) => ({ name: p.name, value: p.ms, note: pct(p.ms / deviceTotal) }))}
          />
        )}
        {h.countries.length > 1 && (
          <BarList
            title="Countries"
            description="Where you were connected from."
            items={h.countries.slice(0, 10).map((c) => ({
              name: countryName(c.name),
              value: c.ms,
              note: pct(c.ms / countryTotal),
            }))}
          />
        )}
        {h.mostSkipped.length > 0 && (
          <RankedList
            title="Most skipped songs"
            items={h.mostSkipped}
            render={(t) => ({
              key: `${t.name}|${t.artist}`,
              title: t.name,
              sub: t.artist,
              url: trackUrl(t.uri),
              time: `${num(t.skips)} skips`,
              detail: `of ${num(t.starts)} plays`,
            })}
          />
        )}
      </div>
    </section>
  );
}
