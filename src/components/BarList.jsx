import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Named horizontal bars, longest first. items: { name, value, note? }[] — `note` shows at the end of the row. */
export function BarList({ title, description, items }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-2.5">
        {items.map((item) => (
          <div
            key={item.name}
            className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-4 sm:grid-cols-[minmax(0,12rem)_1fr_auto]"
          >
            <span className="truncate">{item.name}</span>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-brand-gradient"
                style={{ width: `${Math.max((item.value / max) * 100, 4)}%` }}
              />
            </div>
            <span className="text-sm text-muted-foreground tabular-nums">{item.note}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
