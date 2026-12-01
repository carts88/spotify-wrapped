import { useEffect, useRef, useState } from 'react';
import { clearHistory, importHistory, loadHistory, saveHistory } from './history.js';
import { RankedList } from '@/components/RankedList';
import { StatBand } from '@/components/StatBand';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;

const num = (n) => Math.round(n).toLocaleString();
const mins = (ms) => num(ms / 60000);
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
    s.topDay && [`Minutes on your biggest day, ${fmtDate(new Date(`${s.topDay.date}T12:00`))}`, mins(s.topDay.ms)],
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
          bars={s.breakdown.map((b) => ({
            key: String(b.key),
            label: year === 'all' ? String(b.key) : MONTHS[b.key],
            ms: b.ms,
          }))}
          onSelect={year === 'all' ? setYear : null}
        />
      )}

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

function BarChart({ title, bars, onSelect }) {
  const max = Math.max(...bars.map((b) => b.ms), 1);
  const peak = bars.findIndex((b) => b.ms === max);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {onSelect && <CardDescription>Choose a year to see it month by month.</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="flex h-60 items-stretch gap-0.5">
          {bars.map((b, i) => {
            const Tag = onSelect ? 'button' : 'div';
            return (
              <Tooltip key={b.key}>
                <TooltipTrigger asChild>
                  <Tag
                    {...(onSelect ? { type: 'button', onClick: () => onSelect(b.key) } : { tabIndex: 0 })}
                    aria-label={`${b.label}: ${mins(b.ms)} minutes`}
                    className="group/bar flex min-w-0 flex-1 flex-col gap-2 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    <div className="flex flex-1 flex-col items-center justify-end border-b px-[3px] pt-5">
                      <div
                        className="relative min-h-0.5 w-full max-w-12 rounded-t-[4px] bg-primary transition-[filter] group-hover/bar:brightness-110 group-focus-visible/bar:brightness-110"
                        style={{ height: `${(b.ms / max) * 100}%` }}
                      >
                        {i === peak && (
                          <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs whitespace-nowrap tabular-nums">
                            {mins(b.ms)}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="truncate text-center text-xs text-muted-foreground">{b.label}</span>
                  </Tag>
                </TooltipTrigger>
                <TooltipContent>
                  {b.label}: {mins(b.ms)} minutes
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
