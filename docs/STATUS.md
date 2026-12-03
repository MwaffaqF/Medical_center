# Project status

Last updated: 3 December 2026. A snapshot for whoever picks the work up next (a person or a new session). The code, `README.md` and `docs/MVP-SPEC.md` are the source of truth; this note says where things stand. **No passwords here, ever.**

## Where we are

| Milestone | Status |
|---|---|
| M0 Setup (monorepo, auth, database, CI) | Done |
| M1 Configuration (platform console, 2FA, center settings, doctors, prices) | Done |
| M2 Availability planner and slot engine | Done |
| M3 Public website and online booking/requests | Done |
| M4 Reception (Today, calendar, appointment panel, new bookings, requests inbox, patients) | Done |
| M5 Cash payments, daily cash report, appointments report | **Not started** |
| M6 Pilot preparation (real data, training, acceptance, go-live) | Not started |

Built beyond the original plan, all merged:
- **Branding:** colours, logo, dark logo, cover, slogan, photo slider, website numbers (Settings → Branding).
- **Light/dark mode** for the website and the dashboard.
- **Website redesign:** "porcelain", minimal and luxury, Readex Pro font, arch-shaped hero slider, round doctor cards, light motion that respects reduced motion.
- **Booking page:** month calendar (week starts Saturday; closed or fully booked days greyed out), "Add to calendar" (.ics and Google).
- **Notification centre:** bell with unread count, Notifications page, chime, tab count. Read status is per person (`users.notifications_seen_at`).
- **Same patient across bookings:** phone plus a similar name (`packages/shared/src/names.ts`); "shares phone" marks and one-click merge for managers.
- **Search and sharing:** schema.org data (Dentist/MedicalClinic, Physician), link-preview image, optional Cloudflare Web Analytics.
- **Website caching:** dashboard changes show within about 10 seconds.
- **Free plan only:** photos are stored in KV, not R2, so no payment card is needed.

All pull requests up to #9 are merged. Tests: 131 automated (shared 46, dashboard 5, API 80).

## Test site (Cloudflare "staging", Free plan, no card)

- Website: https://medical-center-web-staging.mwaffaqfanari.workers.dev (`/ar`, `/en`)
- Dashboard: https://medical-center-app-staging.mwaffaqfanari.workers.dev
- Cloudflare account ID: `eb0444b106e291f8a1b8b8ba953b0ca2` (not secret). D1 `medical-center-staging` is in Eastern Europe; the KV namespace is listed in `apps/api/wrangler.jsonc`.
- **Deploys:** every merge into `main` runs the GitHub workflow "Deploy test site" (`.github/workflows/deploy-staging.yml`). It applies the database migrations, then deploys the API with the dashboard, then the website. It uses the repository secret `CLOUDFLARE_API_TOKEN`.
- **Accounts:** manager, receptionist and super admin exist. Their passwords are in the owner's private accounts document, not in the repository. The super admin sets up 2FA at first sign-in.
- **Demo content:** DentaLine Clinic (dental), loaded with `apps/api/scripts/demo-dental.ts --env staging --images <folder>`. It includes 4 **sample** doctors (titled "Sample doctor for the demo"), placeholder phone/WhatsApp numbers, and 3 brand panels made from the logo in the slider. Re-running the script refreshes the sample doctors and the next 14 days of availability.
- **Turnstile (bot check) is off** on the test site; the API only requires it in production.

### Working from a cloud session
- Use the **"medical-center"** environment. It allows `api.cloudflare.com` and the two test-site hosts, and it injects the Cloudflare token for `api.cloudflare.com`.
- Wrangler works from the session with `CLOUDFLARE_API_TOKEN=placeholder CLOUDFLARE_ACCOUNT_ID=eb0444b106e291f8a1b8b8ba953b0ca2 WRANGLER_SEND_METRICS=false` (the proxy replaces the placeholder). Database commands and KV uploads work this way.
- `wrangler deploy` does **not** work from the session: static asset uploads use their own token, which the proxy overwrites. Deploy by merging into `main`.
- GitHub: use `gh api` (REST) only. The development branch is `claude/focused-goodall-ceb4gu`; open a pull request into `main` for each change.

## Waiting on the clinic (DentaLine)
- Real doctors: names, photos, specialties, booking types, prices, working days and hours.
- Real phone and WhatsApp numbers, address, map link, opening hours.
- Real photos of the clinic for the slider.
- Optional real figures (years of experience, patients treated).
- Later, with patients' written consent: before/after photos and testimonials.

## Open decisions
1. **Web address.** Free: rename the `.workers.dev` names (e.g. `dentaline`, `dentaline-staff`). Paid (about 10 USD/year): the clinic's own domain, or a platform domain with one subdomain per clinic. Payment cards from Syria are often refused.
2. **Web Analytics token** from the Cloudflare dashboard (public value), to put in `WEB_ANALYTICS_TOKEN` in `apps/web/wrangler.jsonc`.
3. **Easy test password:** the manager and receptionist on the test site share a simple password chosen for testing. Give each person a strong password before any real use.

## Suggested next steps (owner to choose)
1. Turn on Turnstile for the booking form before real patients (free; needs a site key and a secret).
2. Offline support (keep showing the last loaded agenda, block changes while offline) and a printable daily list per doctor (spec §19.3).
3. **M5:** cash payments, daily cash report with day closing, appointments report, CSV export.
4. M6: real data entry, staff training, acceptance tests, go-live. Before go-live, move to production (separate D1/KV, real secrets, Turnstile, domain).

## Owner preferences learned so far
- Free plans for the MVP; Workers Paid (USD 5/month) only if needed later.
- The website should feel minimal and luxurious with purposeful motion; round doctor portraits are preferred over arches.
- Tell the owner in two steps: **pushed** (pull request link) and then **live** (checked on the test site after their merge).
