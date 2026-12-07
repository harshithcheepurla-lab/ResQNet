# ResQNet

ResQNet is a responsive emergency information and community response demo, built around source attribution, timestamps, and human review. **Demo records are simulated**, centered on a fictional flood response scenario around Vijayawada. Do not use this demo as an emergency dispatch or live facility directory.

## Run locally

- Node.js 20+ and npm
- `npm install`
- `npm run dev`
- Open the local Vite URL for the public landing page. Choose “Open demo” or visit `/dashboard`, then choose Authority, Volunteer, or Citizen in the top bar to explore role-specific actions.

The application is demo-first and runs without credentials. Local records persist in browser storage. Offline reports are stored in IndexedDB and reconcile into this browser's demo workspace when connectivity returns; this is not a server delivery guarantee.

## Features

- Top-bar city selector with saved preference, India-wide city search, and consent-based device location
- City-filtered dashboard metrics, incidents, alerts, requests, tasks, analytics, and resource maps; empty states appear where no city data exists
- Leaflet maps recenter on the selected city; Vijayawada demo records stay scoped to Vijayawada
- Dashboard metrics calculated from current browser demo records
- Report submission with validation, optional GPS, and small image attachment
- Incident list and OpenStreetMap / Leaflet map with filters and report details
- Human review queue with explicit status actions; no AI automatically verifies reports
- Optional Supabase email/password authentication, server-backed incident reports, reviewer RPC, audit history, and private evidence storage (requires environment setup and migrations)
- Demo alert creation, rescue request tracking, volunteer task assignment and progress
- Resource directory entries marked fictional and unverified
- PWA app shell, service worker cache, offline status, IndexedDB pending report queue

## Tech

React, Vite, TypeScript, Tailwind CSS, React Router, Lucide, Leaflet / React Leaflet, Recharts, IndexedDB (`idb`), and Supabase JS. OpenStreetMap tiles and Google Fonts require internet access.

## Supabase setup

The Supabase client, email/password auth, incident list/submit/review calls, private evidence upload, audit history, and report realtime refresh are implemented. They remain inactive until project settings are provided and migrations are applied. This workspace currently has **no `.env.local`, Supabase credentials, or linked project**, so the live backend path could not be exercised here.

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and the project's **anon/public** key. Never put a service-role key in a `VITE_` variable.
3. Apply migrations in order with the Supabase CLI: `npx supabase link --project-ref YOUR_PROJECT_REF`, then `npx supabase db push`. The baseline creates response tables, row policies, reviewer RPCs, a private evidence bucket, and a realtime publication entry. `002_resource_locations.sql` extends the directory tables.
4. Enable email/password in Supabase Auth and set the local/deployed site URL and redirect allowlist. Account creation defaults to Citizen. Volunteer signup only records a request; it does not grant that role.
5. Grant the first administrator role from the Supabase SQL editor after the account has been created: `update public.profiles set role='admin' where id=(select id from auth.users where email='ADMIN_EMAIL');`. Promote volunteers by setting `role='volunteer'` for the approved profile. Signup metadata cannot grant elevated permissions.
6. Restart Vite after changing `.env.local`.

RLS blocks direct report review updates. Human review is performed through an administrator-checked database function that also records history. Reporter contact details are kept in a separate private table. The demo role selector remains available only when Supabase is not configured.

**Connected in the current code:** account access, incident queries/submission, report evidence, verification history/status, supporting-report review, and report realtime refresh.

**Still demo/local:** alerts, rescue requests, volunteer task assignment/progress, notifications, and resource directory data. Their tables and policies are included as a schema foundation, but these pages do not yet use Supabase adapters. Their updates are not shared or live.

## Build

- `npm run build` — TypeScript and production bundle
- `npm run check:navigation` — checks every sidebar route and internal page link has a destination
- `npm run preview` — serve the bundle locally
- Deploy the output of `dist` to Vercel or another static host with SPA fallback. Configure HTTPS for PWA and geolocation support.

## Known limits

No live emergency service integration, push notifications, actual government alerts, or AI provider is connected. Supabase integration cannot run until credentials and migrations are configured. Alerts, rescue requests, tasks, notifications, and directory pages still use demo/local data. Demo role switching is for presentations only and is not authorization. Browser-only queue reconciliation does not send reports to authorities. Service worker shell caching is intentionally small; map tiles and remote assets may be unavailable offline. See `IMPLEMENTATION_REPORT.md` for remaining limits.


## City location and geocoding

The selected city is stored in browser local storage (`rq-location-v1`) and defaults to Vijayawada for existing browsers. Search uses the server endpoint `/api/geocode`, which calls OpenStreetMap Nominatim, restricts results to India, validates city/state/country and coordinate bounds, caches results in memory for 24 hours, and serializes requests at least 1.1 seconds apart per server instance. The Vite development server provides this endpoint locally; `api/geocode.ts` provides a Vercel function for deployment.

Set `RESQNET_GEOCODER_CONTACT` to a real project contact before deploying public city search, and keep `RESQNET_NOMINATIM_URL` server-side if using a Nominatim-compatible provider. Do not put either value in a `VITE_` variable. A serverless deployment may use multiple instances, so production traffic should use a shared cache and global rate limiter or a hosted geocoder with an explicit usage agreement.

The curated directory in `src/data/resources.ts` contains sourced Vijayawada-area hospital locations and clearly fictional Vijayawada shelter points. Other suggested cities currently show empty directory/incident states until city-specific records are added. GPS report coordinates are reverse-geocoded to attribute their actual Indian city. Resource entries do not indicate live availability, open status, or operations status.

