# Service setup: how every outside service is configured

This is the record of how each outside service is set up, so any of them can be rebuilt from scratch. [§17](../blueprint/17-service-accounts.md) is the plan (what each account is for and what it costs); this file is what is actually configured. Where they disagree, this file is right, and the blueprint should be fixed.

**Rules for this file**
- It is public, so it holds **no secrets, account IDs, project references or personal email addresses** (the public `support@` role address is fine). Say where a value comes from, not what it is. Keys live in the password manager (§17.1).
- **Change a service's settings, change this file in the same pull request.** If you changed something in a dashboard, add it here the same day.
- Updated: 2026-12-01 (Stage 0).

**Contents**
1. [Order to rebuild in](#1-order-to-rebuild-in)
2. [Where each setting lives](#2-where-each-setting-lives)
3. [Services](#3-services): Squarespace, Cloudflare, GitHub, Supabase, Netlify, Resend, Sentry, PostHog
4. [Not set up yet](#4-not-set-up-yet)
5. [Rotating a key](#5-rotating-a-key)

---

## 1. Order to rebuild in

Later steps need things the earlier ones produce.

1. **Domain** (Squarespace) and **Cloudflare**: add the domain, point its nameservers at Cloudflare.
2. **GitHub**: the repo, protection, security settings.
3. **Supabase**: the project, then apply the migrations (`supabase/migrations/`), then the auth settings.
4. **Cloudflare R2**: the bucket and its access rules. Then run the data pipeline (`etl/run.py --publish`) to fill it and the database.
5. **Resend**: the sending domain, then enter its SMTP details in Supabase (step 3's auth settings).
6. **Sentry** and **PostHog**: projects and keys.
7. **Netlify**: connect the repo, add every environment variable, then the custom domain and its DNS records.
8. **GitHub secrets** and a manual run of the keep-awake job.
9. Check it all with section 3's "Check" lines.

Keep in the password manager: every key, token and password named below, the recovery codes for each account, and each account's login.

## 2. Where each setting lives

A variable name is the same everywhere. "Local" is `.env.local` at the repo root (git-ignored; copy from `.env.local.example`). Only names matching the allow-list in `apps/web/next.config.ts` reach the app from that file, so the storage secrets and the direct database address there never get into the web app by accident. `DATABASE_URL` is on the list because the server reads it (`apps/web/lib/db.ts`, for `/api/home/summary`); it is never sent to the browser.

| Variable | Local | Netlify | GitHub Actions | What it is |
|---|:-:|:-:|:-:|---|
| `NEXT_PUBLIC_APP_STAGE` | ✓ | ✓ | | `prototype` now; `launch` at Stage 1 (§11.3) |
| `NEXT_PUBLIC_COVERAGE_BBOX` | ✓ | ✓ | | Left empty: the built-in default coverage area |
| `NEXT_PUBLIC_TILES_BASE_URL` | ✓ | ✓ | | The R2 bucket's public address |
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓ | ✓ | | Safe in the browser; row-level security protects the data |
| `SUPABASE_SECRET_KEY` | ✓ | when first needed | | **Server only.** Bypasses row-level security |
| `SUPABASE_ACCESS_TOKEN` | ✓ | | later (migration deploys) | Personal token for the Supabase CLI |
| `DATABASE_URL` | ✓ | ✓ (**secret**, server only) | **secret** (keep-awake job) | Transaction pooler, port 6543. The app reads it on the server for the home summary route |
| `DIRECT_DATABASE_URL` | ✓ | | | Session pooler, port 5432, for migrations and data loads |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | ✓ | | | Used only by the data pipeline's upload |
| `NEXT_PUBLIC_SENTRY_DSN` | ✓ | ✓ | | Where error reports go |
| `SENTRY_ORG`, `SENTRY_PROJECT` | | ✓ | | Names, not secret. Build-time only |
| `SENTRY_AUTH_TOKEN` | | ✓ (secret) | | Uploads source maps during the Netlify build |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | ✓ | ✓ | | Analytics key and the EU address |
| `NEXT_PUBLIC_MONITORING_LOCAL` | optional | **never** | | `true` lets a local copy send test errors and events |
| `PDF_MODE`, `PAYMENTS_ENABLED`, `SIGNUP_MODE`, `RATE_LIMIT_ENABLED`, `ALERTS_ENABLED` | optional | when changed | | Stage switches. Empty means the Stage 0 value |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | | | | Only when `RATE_LIMIT_ENABLED=true` |

Netlify's secrets scan reads the build output. Mark only real secrets as "secret" there (not `SENTRY_ORG` or `SENTRY_PROJECT`, which appear in build logs), and never add `NEXT_PUBLIC_*` values as secret: they are in the public page by design.

Some settings live only in a dashboard (Supabase auth, Resend, PostHog, Sentry). They are listed per service below.

---

## 3. Services

### Squarespace Domains (registrar)
- **Domain:** `whereroost.co.uk`, bought 2026-12-01.
- **Nameservers:** changed to the two Cloudflare gives for the domain (section "Cloudflare"). DNS is edited in Cloudflare, not here.
- **Check:** auto-renew on, registrar lock on, two-factor sign-in on. For `.co.uk`, individuals can hide their registrant details from the public lookup.
- **If the name changes (D1):** buy the new domain, add it to Cloudflare and Netlify, then update the Supabase site URL, the R2 access rules and Resend's sending domain.

### Cloudflare (DNS and map-file storage)
**Account:** free plan, with a card on file (needed for R2).

**DNS** for `whereroost.co.uk`:

| Name | Type | Points to | Proxy | Purpose |
|---|---|---|---|---|
| `@` | CNAME | `apex-loadbalancer.netlify.com` | **DNS only** | The site (Cloudflare flattens a CNAME at the bare domain) |
| `www` | CNAME | the Netlify site's `.netlify.app` address | **DNS only** | Redirects to the bare domain |
| Resend records under `mail` and `resend._domainkey` | CNAME / TXT | exactly as Resend shows | DNS only | Sending and verifying sign-in email (see Resend) |
| `@` TXT SPF, `_dmarc` TXT | TXT | as set when the domain was added | DNS only | Email authentication |

- **The proxy must stay off** for the site records: Netlify issues the site's certificate itself and needs to see its own domain.
- Delete the registrar's default `A` records on `@` (four addresses, left from the registrar's parking page) and its `_domainconnect` record. A name can't have both an `A` and a `CNAME`.
- **Check:** `https://whereroost.co.uk` loads with a valid certificate, and `http://` and `www` redirect to it.

**Email Routing** (the support address, D12):
- On for `whereroost.co.uk`. Cloudflare added its own MX and SPF records on the bare domain; they don't affect the site or Resend's records under `mail`.
- **Custom address** `support@whereroost.co.uk` forwards to the owner's own inbox, which Cloudflare checked with a confirmation link. No catch-all rule.
- Forwarding only: replies are sent from the owner's own address. Sending as `support@` would need a mailbox provider (D12 can be revisited).
- The address is set as `support_email` in `packages/shared/brand.yaml`, and shows on the privacy page.
- **Check:** an email sent to the address from elsewhere reaches the inbox.

**R2 bucket** (the map files):
- **Bucket:** `tiles-stage0`, location automatic.
- **Public access:** the bucket's public `r2.dev` address is switched on, and that address is `NEXT_PUBLIC_TILES_BASE_URL`. (Stage 1 replaces it with a Worker on a `tiles.` subdomain, §17 B3.)
- **CORS rules:**
  - Allowed origins: `https://whereroost.co.uk`, the Netlify `.netlify.app` address, and `http://localhost:3000`. Add any new site address here, or its map won't load. Deploy previews are not allowed, so the map doesn't load there.
  - Allowed methods: `GET`, `HEAD`.
  - Allowed headers: `range`.
  - Exposed headers: `Content-Range`, `Content-Length`, `ETag`.
- **API token** for the upload script: object read and write, ideally limited to this one bucket. It produces the `R2_*` variables.
- **What's in it:** `tiles.json` (the current-version list, read without caching), `areas-v{N}.pmtiles` files (the shapes and figures) and `basemap-{date}.pmtiles` (the background map, 73 MB). All but `tiles.json` are cached for a year, so each new version gets a new name; the basemap is only uploaded once for each date.
- **Check:** `curl -I -H "Origin: https://whereroost.co.uk" <public address>/tiles.json` returns an `Access-Control-Allow-Origin` header; asking a `.pmtiles` file for a byte range with a `Range` header returns `206`.

### GitHub (code, checks, scheduled job)
**Repo settings**
- Visibility: **public** in Stage 0 (§11.9). Goes private after the demo (D17), which needs a paid plan to keep branch protection (§17 B10).
- Merging: **squash only**; merge commits and rebase off; **delete branch after merge** on.
- Default branch `main`.

**Branch protection on `main`** (classic rule)
- Pull request required, with 0 approvals (there's one maintainer).
- Required checks: `Web and shared code`, `Browser tests`, `Data pipeline`. Branches needn't be up to date first.
- Applies to administrators too. No force-pushes, no deletions.

**Security**
- Secret scanning and **push protection** on; Dependabot security updates on.
- Actions: all actions allowed; the default token is read-only; workflows pin each action to a full commit SHA.

**Workflows** (`.github/workflows/`)
- `ci.yml`: lint, type-check, unit tests, build, browser tests and the data pipeline tests on every pull request.
- `keep-awake.yml`: every day at 06:17 UTC, one small query so Supabase's free plan doesn't pause the project (§11.2). It can also be run by hand from the Actions tab.

**Actions secrets** (Settings → Secrets and variables → Actions)
- `DATABASE_URL`: the transaction-pooler string from `.env.local`.

**Check:** open a pull request and the three checks appear; run "Keep the database awake" by hand and it goes green. GitHub switches off scheduled jobs in a public repo after 60 days with no commits, so if the project goes quiet, re-enable it in the Actions tab.

### Supabase (database and sign-in)
**Project:** free plan, region **London (eu-west-2)**. A free project pauses after about a week of no activity, which the keep-awake job prevents. Free-plan limits: 500 MB database (the Stage 0 budget is 400 MB, §11.4).

**Database**
- Schema changes only through `supabase/migrations/`, made with the Supabase CLI. Never edit an applied migration.
- To apply: `supabase link --project-ref <ref>` with `SUPABASE_ACCESS_TOKEN` and the database password set in the environment, then `supabase db push --skip-vault`. Without a local database this goes straight to the live project, so ask first in Stage 0 (CLAUDE.md).
- Tables have row-level security on. The map tables allow no access through the public API; account tables let a signed-in user read their own rows only (§5).
- **Connection strings** (Project Settings → Database → Connect): the transaction pooler (port 6543) is `DATABASE_URL`; the session pooler (port 5432) is `DIRECT_DATABASE_URL`. The direct `db.<ref>` host is IPv6 only, so it isn't used.
- **API keys** (Project Settings → API Keys): the publishable key and the secret key.
- **Access token** for the CLI: Account → Access Tokens.

**Authentication** (Authentication section). These are the required settings; the sign-in step in `PROGRESS.md` is ticked once they're all in place and a real sign-in has worked.
- **Sign In / Providers → Email:** on, with "Allow new users to sign up" **off** (invite-only), "Confirm email" on, and the **email code length set to 6**. (Supabase's default is 8, and the app accepts only 6. Don't confuse it with the minimum password length, which sits nearby and isn't used.) No other providers yet.
- **Emails → SMTP Settings:** custom SMTP on.
  - Sender address `no-reply@mail.whereroost.co.uk`, sender name `WhereRoost`.
  - Host `smtp.resend.com`, port `465`, username `resend`, password a Resend API key with sending access only.
- **Emails → Templates → Magic Link** (this is the code email): subject `Your WhereRoost sign-in code`, body:
  ```html
  <p>Your sign-in code is:</p>
  <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
  <p>Enter it on the sign-in page. It works once and expires soon.</p>
  <p>If you didn't ask for this, you can ignore this email.</p>
  ```
- **URL Configuration:** Site URL `https://whereroost.co.uk`. Redirect URLs: `https://whereroost.co.uk/**`, the `.netlify.app` address, `http://localhost:3000/**` (only needed once links or sign-in with Google are added).
- **Inviting a tester:** Authentication → Users → Add user → **Create new user**, email plus a long random password nobody keeps, **Auto Confirm User** ticked. They then sign in at `/sign-in` with an emailed code. Don't use "Send invitation": that sends a link, and an invited-but-unconfirmed user can't request a code while sign-up is off.
- **Removing someone:** delete the user; their profile, plan and overrides are deleted with them.
- **Giving a tester paid features:** add a row to `entitlement_overrides` for them (§9.4).

**Check:** sign in at `/sign-in` with an invited address and the code arrives within a minute; an address that isn't a user gets the same screen but no email.

### Netlify (hosting)
**Site:** free plan. The free plan runs server code in the **US**, and the region can't be chosen (D4); the plan is 300 credits a month, with each production deploy costing 15.

**Build settings**
- Repo connected through the Netlify GitHub app. **Production branch `main`**; pull requests get deploy previews (turn previews for forks off if the setting is shown).
- **Base directory:** empty (the repo root). **Package directory:** `apps/web`, so the whole workspace installs and `apps/web/netlify.toml` is read.
- Build command, publish directory, Node 24, the skip-unchanged-commits rule and the Next.js plugin are in `apps/web/netlify.toml`. They are in the repo on purpose; change them there, not in the dashboard.
- **Project visibility:** public. A new project can start private, which shows a login wall.

**Environment variables:** every row marked Netlify in section 2. After changing one, trigger a new deploy: values are baked in at build time.

**Domain management**
- Primary domain `whereroost.co.uk`; `www.whereroost.co.uk` and the `.netlify.app` address redirect to it.
- HTTPS: automatic (Let's Encrypt), renewed by Netlify. It needs the DNS records in the Cloudflare section and takes a few minutes the first time.

**Check:** a pull request gets a preview and a production merge deploys; the site loads over HTTPS with the map drawn; `/api/health` answers `ok`.

### Resend (sign-in email)
- **Account:** free plan (about 3,000 emails a month, with a lower daily cap; check the current numbers).
- **Domain:** `mail.whereroost.co.uk`, in the **EU (Ireland)** region. Resend lists the DNS records to add in Cloudflare (DKIM, the sending and bounce records and SPF). **Status must read "Verified".**
- **API key:** sending access only, limited to this domain, named for its use. It's entered in Supabase's SMTP password, and nowhere else.
- **Check:** sign in as above and the email arrives from `no-reply@mail.whereroost.co.uk`; Resend's log shows it delivered.
- **Later** (phase 10): a separate key as `RESEND_API_KEY` for digests and alerts, a sending address such as `alerts@mail.whereroost.co.uk`, and a check that the plan's limits cover the volume.

### Sentry (error reports)
- **Account:** free plan, **EU data region** (fixed at sign-up).
- **Project:** `whereroost`, platform Next.js. The DSN is `NEXT_PUBLIC_SENTRY_DSN`.
- **Project settings → Security & Privacy:** **prevent storing of IP addresses** on; data scrubbing left on.
- **Alerts:** a new issue emails the owner (the default rule).
- **Source maps:** an auth token (an organisation token with permission to upload releases and source maps) is `SENTRY_AUTH_TOKEN` on Netlify. The build uploads maps only on Netlify, then deletes them from the site. Netlify also needs `SENTRY_ORG` and `SENTRY_PROJECT` (the short names from the Sentry URL).
- **What the app sends:** reports with no cookies, headers, IP address, query strings or breadcrumbs (`packages/shared/src/privacy.ts`). That's enforced in code and tested.
- **Check:** `NEXT_PUBLIC_MONITORING_LOCAL=true` in `.env.local`, run a local production build, and throw an error; it appears in Sentry within a minute with the environment `local`. On Netlify, errors carry the environment `production` or `deploy-preview`.

### PostHog (analytics, only after consent)
- **Account:** free plan, **EU Cloud**. **Project** `whereroost`. Key is `NEXT_PUBLIC_POSTHOG_KEY`; host `https://eu.i.posthog.com`.
- **Project settings:**
  - **Discard client IP data** on.
  - Autocapture, heatmaps, session replay, surveys and exception capture **off** (also off in code, so a dashboard change can't turn them on).
  - Web vitals on (page speed timings).
- **What the app sends:** only the events listed in `packages/shared/analytics/events.ts` (§14), plus page speed timings and `$identify` after sign-in. It sends nothing before a visitor accepts, and only from the live site.
- **Check:** open the live site, accept analytics, tap an area; `area_opened` appears under Activity.

---

## 3a. Hand downloads

One source can't be fetched by a script: **Environment Agency surface-water risk** (`ea_surface_water`). Steps are in its `notes` in `etl/sources.yaml`: on the Defra Data Services Platform page, upload the coverage box (a shapefile made from `bbox` in `etl/coverage.yaml`, in British National Grid), choose the layer `rofsw` and GeoPackage, and save the zip as `data/raw/ea_surface_water/<version>/ea_surface_water.zip`. No account was needed in December 2026.

## 4. Not set up yet

Details for each are in §17; add them to this file when they are set up.

| When | What | Notes |
|---|---|---|
| Phase 1b | **Upstash** (A9), if rate limiting is switched on in Stage 0 | EU Redis database; `UPSTASH_REDIS_REST_*` in Local and Netlify |
| Phase 3 | Lighthouse in CI | No service needed |
| Phase 10 | **Resend** key for digests and alerts; the alerts worker's host and secret; `EMAIL_TOKEN_SECRET` | §17 A6 |
| Stage 1 scale-up (§11.5) | **Supabase Pro** and a separate staging project (B1); **Stripe** (B5); **Cloudflare Workers + Turnstile** (B3); **PDF worker host** (B4); **Google** and **Apple** sign-in (B6, B7); Search Console (B8); GitHub paid plan (B10); a hosting decision (D5) | Each needs its own vault entry, and the staging project gets its own keys, so staging never uses production keys |
| Later | App stores, RevenueCat, EPC and other keys | §17.4 |

## 5. Rotating a key

If a key is shown in chat, an email, a screenshot or a commit, treat it as compromised: **rotate it, don't just delete the message** (CLAUDE.md).

1. Make a new key in the service's dashboard, then revoke the old one.
2. Update every place the variable lives (section 2): the password manager, `.env.local`, Netlify (then redeploy) and GitHub secrets.
3. Check the service still works (its "Check" line above).

Keys that expire on their own: Apple's sign-in secret every six months (when added), and the Netlify, Sentry and Supabase personal tokens if set to expire.
