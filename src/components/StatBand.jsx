/** Figures set under short rules, like the credits block on a sleeve. stats: [label, value][] */
export function StatBand({ stats }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-6">
      {stats.map(([label, value]) => (
        <div
          key={label}
          className="flex flex-col-reverse justify-end gap-1 border-t pt-3"
        >
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-figure text-3xl break-words text-primary">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
