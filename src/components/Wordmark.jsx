import { cn } from '@/lib/utils';

/** Bold "Wrapped" followed by "Anytime" in the green-to-pink gradient. */
export function Wordmark({ className, as: Tag = 'h1' }) {
  return (
    <Tag className={cn('leading-none font-extrabold tracking-[-0.03em]', className)}>
      Wrapped<span className="ml-1 text-brand-gradient">Anytime</span>
    </Tag>
  );
}
