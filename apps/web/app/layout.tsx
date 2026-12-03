import type { Metadata, Viewport } from 'next';
import { Figtree } from 'next/font/google';
import { brand } from '@app/shared';
import { Monitoring } from '@/components/monitoring';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree' });

export const metadata: Metadata = {
  title: brand.name,
  description: brand.tagline,
  // A private preview: not for search engines (§9.8).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#74355f' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={figtree.variable} suppressHydrationWarning>
      <head>
        {/* Follows the system unless the visitor chose; the script sets it before anything is drawn (no flash of the wrong colours). */}
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Monitoring />
      </body>
    </html>
  );
}
