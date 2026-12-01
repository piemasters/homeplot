'use client';

import { cleanProperties, scrubUrls, type EventName, type Events } from '@app/shared';
import type { PostHog } from 'posthog-js';
import { monitoring, stage } from '@/lib/config';
import { readConsent } from '@/lib/consent';

// PostHog is downloaded and started only after the visitor agrees (§4, §9.9). Before that, nothing is
// loaded, stored or sent, and events are dropped rather than saved up.
let client: Promise<PostHog> | undefined;

function load(settings: NonNullable<typeof monitoring.analytics>) {
  client ??= (async () => {
    await import('posthog-js/dist/web-vitals'); // bundled, so no script is fetched from elsewhere
    const { default: posthog } = await import('posthog-js');
    posthog.init(settings.key, {
      api_host: settings.host,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_dead_clicks: false,
      capture_exceptions: false,
      capture_heatmaps: false,
      enable_heatmaps: false,
      // Timings only: without "attribution", nothing about which part of the page was slow is collected.
      capture_performance: { web_vitals: true, web_vitals_attribution: false },
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
      person_profiles: 'identified_only',
      persistence: 'localStorage+cookie',
      // Test browsers look like robots, which PostHog would otherwise ignore.
      opt_out_useragent_filter: settings.testing,
      disable_compression: settings.testing,
      // Off, with nothing saved, unless switched on below: this also covers the moment after PostHog is reset.
      opt_out_capturing_by_default: true,
      opt_out_persistence_by_default: true,
      // Checked for every event, including ones PostHog was already holding when the answer changed.
      before_send: (event) => (event && readConsent() === 'granted' ? { ...event, properties: scrubUrls(event.properties) } : null),
    });
    if (readConsent() === 'granted') allow(posthog);
    return posthog;
  })();
  return client;
}

function allow(posthog: PostHog) {
  posthog.opt_in_capturing({ captureEventName: false });
  posthog.register({ stage: stage.appStage });
}

// Everything PostHog saves in the browser starts with one of these.
const STORED = /^(ph_|__ph)/;

/** Deletes the identifier and settings PostHog saved, including cookies it set for the parent domain. */
function forget() {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    Object.keys(storage)
      .filter((key) => STORED.test(key))
      .forEach((key) => storage.removeItem(key));
  }
  const labels = window.location.hostname.split('.');
  const domains = ['', ...labels.map((_, i) => `; domain=.${labels.slice(i).join('.')}`)];
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0]!;
    if (STORED.test(name)) for (const domain of domains) document.cookie = `${name}=; max-age=0; path=/${domain}`;
  }
}

/** Starts or stops analytics to match the visitor's answer. */
export async function applyConsent() {
  const settings = monitoring.analytics;
  if (!settings) return;
  if (readConsent() === 'granted') {
    const posthog = await load(settings);
    if (readConsent() === 'granted' && posthog.has_opted_out_capturing()) allow(posthog);
    return;
  }
  if (client) {
    const posthog = await client;
    posthog.opt_out_capturing();
    posthog.reset(); // drops the identifier, and returns to the default, which is off
  }
  try {
    forget();
  } catch {
    // The browser doesn't allow storage, so nothing was saved.
  }
}

export async function track<E extends EventName>(event: E, properties: Events[E]) {
  const settings = monitoring.analytics;
  if (!settings || readConsent() !== 'granted') return;
  try {
    const posthog = await load(settings);
    if (readConsent() === 'granted') posthog.capture(event, cleanProperties(event, properties));
  } catch (error) {
    console.warn('analytics unavailable', error);
  }
}

/** Links what a signed-in visitor does to their account's identifier, never their email (§14.2). */
export async function identify(accountId: string) {
  const settings = monitoring.analytics;
  if (!settings || readConsent() !== 'granted') return;
  try {
    const posthog = await load(settings);
    if (readConsent() === 'granted') posthog.identify(accountId);
  } catch (error) {
    console.warn('analytics unavailable', error);
  }
}

/** After signing out, later visits on this device are no longer linked to the account. */
export async function endIdentity() {
  if (!client) return;
  const posthog = await client;
  posthog.reset(); // also switches analytics off, so switch it back on if allowed
  if (readConsent() === 'granted') allow(posthog);
}
