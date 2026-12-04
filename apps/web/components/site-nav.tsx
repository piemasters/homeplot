import { brand } from '@app/shared';
import { currentVersion } from '@app/shared/versions';
import Link from 'next/link';
import { AccountLink } from '@/components/account-link';
import { ThemeToggle } from '@/components/theme-toggle';
import { HomeIcon, ListIcon, MapIcon, MoreIcon } from '@/components/icons';

type Page = 'map' | 'matches' | 'my-home' | 'more';

const ITEMS = [
  { id: 'map', href: '/', label: 'Map', Icon: MapIcon },
  { id: 'matches', href: '/matches', label: 'Matches', Icon: ListIcon },
  { id: 'my-home', href: '/my-home', label: 'My Home', Icon: HomeIcon },
  { id: 'more', href: '/more', label: 'More', Icon: MoreIcon },
] as const;

/** The top bar: on larger screens only (§18.3). */
export function TopBar({ current }: { current: Page }) {
  return (
    <header className="hidden items-center gap-6 border-b border-border bg-card px-4 py-2 md:flex">
      <div className="flex items-center gap-2">
        <Link href="/" className="text-lg font-extrabold">{brand.name}</Link>
        <Link href="/versions" prefetch={false} aria-label={`v${currentVersion}, version log`} className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">v{currentVersion}</Link>
      </div>
      <nav aria-label="Main" className="flex gap-1">
        {ITEMS.filter((item) => item.id !== 'more').map(({ id, href, label }) => (
          <Link key={id} href={href} prefetch={false} aria-current={current === id ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold ${current === id ? 'bg-accent text-primary' : 'text-foreground'}`}>
            {label}
          </Link>
        ))}
      </nav>
      <nav aria-label="Account and information" className="ml-auto flex items-center gap-4">
        <AccountLink />
        <Link href="/more" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline">More</Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}

/** The bottom bar: on phones only. Matches and My Home are signposts until they're built. */
export function BottomNav({ current }: { current: Page }) {
  return (
    <nav aria-label="Main" className="grid grid-cols-4 border-t border-border bg-card md:hidden">
      {ITEMS.map(({ id, href, label, Icon }) => (
        <Link key={id} href={href} prefetch={false} aria-current={current === id ? 'page' : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${current === id ? 'text-primary' : 'text-muted-foreground'}`}>
          <span className={`flex h-7 w-12 items-center justify-center rounded-full ${current === id ? 'bg-accent' : ''}`}><Icon /></span>
          {label}
        </Link>
      ))}
    </nav>
  );
}
