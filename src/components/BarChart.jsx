import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * Vertical bars with the tallest one labelled.
 * bars: { key, label, value, tick? }[] — `tick` replaces the label under the bar (use '' to hide it).
 * format(value) → text such as "1,234 minutes". onSelect(key) makes the bars buttons.
 */
export function BarChart({ title, description, bars, format, onSelect, short = format }) {
  const max = Math.max(...bars.map((b) => b.value), 1);
  const peak = bars.findIndex((b) => b.value === max);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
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
                    aria-label={`${b.label}: ${format(b.value)}`}
                    className="group/bar flex min-w-0 flex-1 flex-col gap-2 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    <div className="flex flex-1 flex-col items-center justify-end border-b px-[3px] pt-5">
                      <div
                        className="relative min-h-0.5 w-full max-w-12 rounded-t-[4px] bg-primary transition-[filter] group-hover/bar:brightness-110 group-focus-visible/bar:brightness-110"
                        style={{ height: `${(b.value / max) * 100}%` }}
                      >
                        {i === peak && (
                          <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs whitespace-nowrap tabular-nums">
                            {short(b.value)}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="h-4 truncate text-center text-xs text-muted-foreground">{b.tick ?? b.label}</span>
                  </Tag>
                </TooltipTrigger>
                <TooltipContent>
                  {b.label}: {format(b.value)}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
