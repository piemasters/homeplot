'use client';

import { setTheme, useScheme } from '@/lib/theme';

/** A sun that turns into a moon, for the top bar on a large screen. The picture follows the page's `data-scheme` (set before anything is drawn), so it never animates on load. */
export function ThemeToggle() {
  const scheme = useScheme();
  const dark = scheme === 'dark';
  return (
    <button type="button" role="switch" aria-checked={dark} onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="theme-toggle inline-flex size-11 items-center justify-center rounded-full text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
      <span className="sr-only">Dark mode</span>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <mask id="theme-toggle-cut">
          <rect width="24" height="24" fill="#fff" />
          <circle className="theme-toggle-cut" cx="24" cy="0" r="6.5" fill="#000" />
        </mask>
        <g mask="url(#theme-toggle-cut)">
          <circle className="theme-toggle-body" cx="12" cy="12" r="5" fill="currentColor" />
        </g>
        <g className="theme-toggle-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
        </g>
      </svg>
    </button>
  );
}
