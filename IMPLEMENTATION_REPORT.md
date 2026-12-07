# ResQNet Implementation and Test Report

Updated 6 December 2026.

## Changes made

- Added optional Supabase email/password authentication. Configured projects require a signed-in account to enter the workspace. New accounts receive the Citizen role; volunteer access is a request, and admin/volunteer privileges must be assigned by a trusted administrator.
- Added `supabase/migrations/001_initial.sql` for profiles, emergency reports, review history, private reporter contact details, evidence metadata, support links, alerts, rescue requests, tasks, shelters, hospitals, and notifications. It enables RLS, uses admin-checked review/support/task RPCs, creates a private evidence bucket, and enables report realtime when the Supabase publication exists.
- Made resource migration `002_resource_locations.sql` constraints rerunnable.
- Connected incident list/create, evidence upload, private contact storage, review history/status, supporting-report review, and realtime refresh to Supabase when configured. Offline reports remain in IndexedDB until server confirmation; failed sync leaves them queued.
- Added a Settings page and working sidebar route for it. Made the Alerts bell open the Alerts page and the profile gear open Settings. In configured mode, demo role switching is hidden and the account role is read from `profiles`.
- Added mobile scrolling for the sidebar and narrower header/settings/auth layouts.
- Added `npm run check:navigation`, which checks all sidebar destinations, internal route links, and landing-page anchors.

## Checks completed

- `npm run build` passed: TypeScript check and Vite production bundle. Vite reports a non-blocking main-bundle size warning (about 837 kB minified).
- `npm run check:navigation` passed: 11 sidebar routes, 10 internal page-link targets, and the two landing anchors resolve in source.
- Form, map, reports, verification, alerts, rescue, tasks, resources, analytics, profile/settings controls were reviewed in source for their routes and handlers. **A fresh in-browser click-through of every page/button and a visual mobile pass were not available in this run**, so those interactions are not reported as fully tested.
- Supabase CLI and `psql` are not installed, and no `.env.local`, Supabase project credentials, or linked project are present. SQL migrations, sign-in, RLS behavior, uploads, realtime, and cross-user role enforcement could not be run against a live database.
- No deployment was performed.

## Working only after configuration

The Supabase implementation is code-complete for sign-in, incident fetch/submission, verification RPCs, supporting-report review, evidence upload, and incident realtime refresh. It is **not confirmed operational** until the project is configured, migrations are applied, Auth redirect settings are set, and end-to-end tests pass against that project.

Apply `001_initial.sql` followed by `002_resource_locations.sql`, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local`, enable email/password Auth, then promote approved profiles through the SQL editor. Never use a service-role key in browser configuration.

## Remaining gaps

- Alerts, rescue requests, volunteer task assignment/progress, notifications, and resource directory pages still use demo/local data. Their Supabase tables and base policies exist, but those pages are not wired to the backend adapters yet. The UI labels connected scope as reports/account access only.
- Demo data remains simulated and is not synchronized to authorities or responders. Browser-only fallback queue reconciliation is local storage only. Supabase queue sync is implemented but untested without credentials.
- Full browser click-through, mobile visual QA, offline/reconnect emulation, duplicate submission testing, and database security tests remain required before deployment.
- Existing analytics and demo resource records should not be treated as live operational data.
- The production JavaScript bundle has a non-blocking chunk-size warning.

