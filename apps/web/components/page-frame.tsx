import type { ReactNode } from 'react';
import { BottomNav, TopBar } from '@/components/site-nav';

type Page = 'map' | 'matches' | 'my-home' | 'more';

/** The frame around a simple page: the top bar on larger screens, the bottom bar on phones. */
export function PageFrame({ current, children }: { current: Page; children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <TopBar current={current} />
      <main className="mx-auto min-h-0 w-full max-w-2xl flex-1 overflow-y-auto px-4 py-6 leading-relaxed">{children}</main>
      <BottomNav current={current} />
    </div>
  );
}
