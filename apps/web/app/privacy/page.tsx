import { brand } from '@app/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AnalyticsChoice } from '@/components/analytics-choice';

export const metadata: Metadata = { title: `Privacy · ${brand.name}` };

// DRAFT for the preview. Review before testers are invited; the full notice comes before payments (§9.9).
const heading = 'mt-6 mb-2 text-lg font-extrabold';

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-6 leading-relaxed">
      <Link href="/" className="inline-flex min-h-11 items-center font-bold text-primary underline">
        Back to the map
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold">Privacy</h1>
      <p className="mt-2">
        {brand.name} is an early preview. This page says what is collected when you use it. Last updated 3 December 2026.
      </p>

      <h2 className={heading}>Using the map</h2>
      <p>
        You don’t need an account. The companies that deliver the site (Netlify for the pages, Cloudflare for the map files)
        receive your internet address and browser details, as any website host does, to send you the pages and keep them secure.
      </p>

      <h2 className={heading}>Searching</h2>
      <p>
        When you search for a postcode or place, what you type is sent to postcodes.io, a free lookup service, to find where it
        is. We don’t store it, and it isn’t sent anywhere else.
      </p>

      <h2 className={heading}>Your choices and saved areas</h2>
      <p>
        What matters to you (your starting point, must-haves, priorities and any places you add) is kept in the page address,
        so a link carries it, and in your browser for as long as the tab is open. Areas you save to your shortlist, your notes
        and the high-contrast colour setting are kept in your browser on this device until you remove them. None of this is sent
        to us. If you allow analytics, we count which kinds of setting were changed, never the places, prices or notes.
      </p>

      <h2 className={heading}>Your location</h2>
      <p>
        If you tap the button to show your location, your browser asks first. Your location is used only to move the map and
        draw a dot, on your own device. It isn’t sent to us or anyone else, and it isn’t stored.
      </p>

      <h2 className={heading}>Accounts, for invited testers</h2>
      <p>
        If you’re invited and sign in, your email address and the dates you signed up and signed in are held by Supabase in
        London. Resend, an email company, delivers the message with your sign-in code. A cookie keeps you signed in on that
        device until you sign out. We use these only to run your account, and you can ask for it to be deleted at any time.
      </p>

      <h2 className={heading}>Error reports</h2>
      <p>
        If something breaks, a report goes to Sentry, held in the European Union: the error, the page’s path, your browser type
        and the time. We remove anything after “?” in page addresses, set no cookies for this and ask Sentry not to keep your
        internet address. We do this because we need to find and fix faults.
      </p>

      <h2 className={heading}>Analytics, only if you agree</h2>
      <p>
        If you allow it, PostHog, held in the European Union, records which parts of the site are used (for example, that an
        area was opened, with its census area code) and how quickly pages respond. It uses a random identifier saved in your
        browser. If you sign in, this is linked to your account’s identifier. It records no names or email addresses, doesn’t record your screen, and removes anything after “?” in page
        addresses. You can change your choice here at any time; turning it off deletes the identifier from your browser:
      </p>
      <div className="mt-3">
        <AnalyticsChoice />
      </div>

      <h2 className={heading}>Your rights</h2>
      <p>
        You can ask what is held about you, and ask for it to be corrected or deleted. You can also complain to the Information
        Commissioner’s Office (ico.org.uk).
      </p>
      <p className="mt-2">
        {brand.support_email ? `Contact: ${brand.support_email}` : 'Contact details will be added before testers are invited.'}
      </p>
    </main>
  );
}
