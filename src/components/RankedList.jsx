import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const SHOWN = 10;

/**
 * A ranked list set like the tracklist on the back of a record.
 * render(item) → { key, title, sub?, image?, url?, time?, detail? }. When `time` is given, a dotted
 * leader runs from the title to it.
 */
export function RankedList({ title, items, render }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, SHOWN);

  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol>
          {shown.map((item, i) => {
            const r = render(item);
            const Meta = r.url ? 'a' : 'div';
            return (
              <li key={r.key} className="flex items-center gap-3 border-b py-2.5 last:border-b-0">
                <span className="w-6 shrink-0 text-right text-sm font-medium text-muted-foreground tabular-nums">
                  {i + 1}
                </span>
                {r.image !== undefined &&
                  (r.image ? (
                    <img src={r.image} alt="" className="size-11 shrink-0 rounded-sm object-cover" />
                  ) : (
                    <div className="size-11 shrink-0 rounded-sm bg-muted" />
                  ))}
                <Meta
                  className={cn('flex min-w-0 flex-col', !r.time && 'flex-1', r.url && 'hover:underline')}
                  {...(r.url ? { href: r.url, target: '_blank', rel: 'noreferrer' } : {})}
                >
                  <span className="truncate font-semibold">{r.title}</span>
                  {r.sub && <span className="truncate text-sm text-muted-foreground">{r.sub}</span>}
                </Meta>
                {r.time && (
                  <>
                    <span aria-hidden className="mb-1.5 min-w-4 flex-1 self-end border-b-2 border-dotted" />
                    <span className="flex shrink-0 flex-col items-end tabular-nums">
                      <span className="font-semibold">{r.time}</span>
                      {r.detail && <span className="text-xs text-muted-foreground">{r.detail}</span>}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </CardContent>
      {items.length > SHOWN && (
        <CardFooter className="mt-auto">
          <Button variant="ghost" size="sm" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show top 10' : `Show all ${items.length}`}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
