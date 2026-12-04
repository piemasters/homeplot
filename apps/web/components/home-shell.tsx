import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One card on the dashboard: a title (with a badge if it isn't built yet) and its content. */
export function Shell({ title, badge, children, dashed }: { title: string; badge?: string; children: ReactNode; dashed?: boolean }) {
  return (
    <li>
      <section aria-label={title} className={cn('rounded-lg border border-border p-4', dashed && 'border-dashed')}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-extrabold">{title}</h2>
          {badge && <span className="flex-none rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">{badge}</span>}
        </div>
        {children}
      </section>
    </li>
  );
}
