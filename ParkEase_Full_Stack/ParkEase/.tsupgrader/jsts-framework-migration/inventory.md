# Framework Migration Inventory

## Scope and source baseline

- Repository root / package directory: `ParkEase/` (no Git repository is present).
- Source UI: static HTML with browser-native JavaScript in `public/`; there is no UI framework or bundler.
- Target: React with Vite, built in the existing project root. The driver and admin screens are in scope. The existing Express server and login page remain in use.
- Runtime: Node.js `v24.21.0` on Windows. The backend declares Node `>=18`; Vite 6 supports Node 18 and newer, so the existing runtime floor can be preserved.
- HTTP source baseline, captured against the running Express server before migration edits: `/`, `/parking.html`, `/admin.html`, and `/login.html` each returned HTTP 200.
- Source test baseline: `server/npm test` passed all 3 pricing tests.
- MongoDB was connected to local `127.0.0.1/parkease` when the source server was started.
- Baseline limitation: the `typescript_validate_runtime` tool was not available in the active tool catalog. These source results are direct shell checks, not a persisted runtime-validation baseline. The user chose HTTP-only validation rather than browser recording.
- Before connecting React to the normal dashboard URLs, direct baseline checks were repeated: 2 frontend tests and 5 backend tests passed; `/`, `/parking.html`, `/admin.html`, `/login.html`, and `/react-app/` returned HTTP 200. This is not a persisted runtime-validation result.

## Source topology and behavior

| Unit | Count | Source | Behavior |
|---|---:|---|---|
| Static HTML pages | 4 | `public/index.html`, `public/login.html`, `public/parking.html`, `public/admin.html` | Landing, authentication, driver dashboard, admin console |
| Browser JavaScript files | 4 | `public/auth.js`, `public/login.js`, `public/script.js`, `public/admin.js` | Shared API/session client, login/register, driver parking UI, admin analytics |
| Shared and page stylesheets | 5 | `public/theme.css`, `public/style.css`, `public/admin.css`, `public/login.css`, `public/welcome.css` | Theme tokens and page-specific styling |
| Driver parking behaviors | 9 | `public/script.js` | Levels, availability, category filter, gate finder, booking/photo upload, details, release, refresh, session filter |
| Admin behaviors | 5 | `public/admin.js` | Level filter, stats/revenue, category occupancy, booking/photo table, release/refresh |
| Backend HTTP route families | 3 | `server/routes/auth.js`, `server/routes/bookings.js` | Authentication, booking lifecycle, protected photo and pricing endpoints |
| Source Node test files at baseline | 1 | `server/test/pricing.test.js` | Occupancy threshold and tier/gate pricing rules |

The React driver/admin screens must retain the existing authentication roles, booking/photo workflow, pricing/occupancy display, level/category filters, gate finder, admin analytics, and private photo access. Drivers cannot release bookings; only admins can release active bookings. New requested cross-cutting features are a persisted light/dark theme, live booking expiry countdowns, a demo-only QR/counter checkout after booking with a downloadable PDF receipt, and toast notifications in place of inline status messages.

## Framework configuration and commands

- Backend package: `server/package.json`; `start` runs `node server.js`, `dev` runs `node --watch server.js`, and `test` runs `node --test`.
- Backend lockfile: `server/package-lock.json`; `npm ci` previously completed successfully.
- Backend serves `public/` through Express and exposes `/api/auth` and `/api/bookings`.
- The source baseline had no root package manifest, frontend build, CI configuration, or test/browser automation configuration. The target adds a root Vite/React package and build.
- Official guidance consulted: React's [Add React to an Existing Project](https://react.dev/learn/add-react-to-an-existing-project) recommends a modular Vite setup when no bundler exists; Vite 6's [Getting Started](https://v6.vite.dev/guide/) documents its dev server/build workflow. Vite 6.4.6 supports the existing Node 18 floor.

## Route integration scope

- The user explicitly requested that React be connected to the active project after the separate preview was not what they expected.
- `server/server.js` now serves the built React entry at the existing `/parking.html` and `/admin.html` URLs. The built static app remains available at `/react-app/`.
- The React client reads the existing `parkease_session` sessionStorage value, uses the current `/api` endpoints, and enforces the user/admin view from the authenticated role. The current `/` landing page and `/login.html` remain unchanged; their existing redirects point at the dashboard URLs, which will now serve React.
- Original `public/parking.html`, `public/admin.html`, and their scripts/styles remain on disk as source/rollback material. Express startup commands and backend routes are unchanged.
- The target currently has 3 test files (1 frontend helper test file and 2 backend test files), with 3 frontend and 5 backend tests passing.
- Direct target verification passed: both dashboard URLs contain the React root marker and their hashed JS/CSS assets return HTTP 200; `/`, `/login.html`, and `/react-app/` return HTTP 200; the unauthenticated pricing endpoint returns HTTP 401.
- An isolated temporary MongoDB database verified the demo-payment API: non-owner payment returns 403, owner payment records `demo-paid`, repeating a payment is idempotent, and the active-bookings endpoint returns the updated state. The temporary database was dropped after the check.
- Release policy: `DELETE /api/bookings/:id` uses the existing `requireRole('admin')` middleware, and release controls are absent from both driver screens. The isolated MongoDB API check confirmed driver release is denied for unpaid and demo-paid bookings while admin release succeeds.
- Receipt generation is a dependency-free PDF marked as simulated/no payment processed. Three focused helper tests cover PDF structure/content and checkout route parsing; browser download was not exercised.
- Full runtime-validation tool replay remains unavailable in the active tool catalog. No browser flow was recorded or run, consistent with the earlier HTTP-only validation choice.

## Contract changes

| Contract | Source value | Target value | Why required | Alternatives considered | Validation evidence | Approval status |
|---|---|---|---|---|---|---|
| Backend startup | `cd server && npm start`, Express serves `public/` | Preserve unchanged; serve built React output under `public/react-app/` and map existing dashboard URLs to its entry | Keep current login, API and server startup contracts | Replace Express; add a separate production server | Updated server connected to MongoDB; route and asset checks pass | preserved |
| Browser UI framework | Static HTML + browser JavaScript | React with Vite for driver/admin screens | User selected migration of both screens to React | React islands; keep vanilla screens as final UI | React production build and route probes pass | approved change |
| Frontend build tooling | No frontend build tool or root package | Add Vite 6 build/dev scripts and React dependencies at project root; preserve backend scripts | JSX and modular React application require a build pipeline | CDN scripts; Vite latest (raises Node floor) | Vite build and frontend tests pass; Vite 6 supports the existing `>=18` floor | approved change |
| Node runtime floor | Backend `engines.node >=18` | Preserve `>=18` for backend and Vite 6 tooling | Avoid an unnecessary runtime-floor change | Vite 7+ would require Node 20.19+ | Package engine evidence; test on Node 18 remains pending | preserved |
| Driver/admin UI routes | Static pages served at `/parking.html` and `/admin.html` | Serve React on those URLs and keep its preview at `/react-app/`; leave the source files in place | User explicitly asked to connect the React implementation to the active project | Keep the React app as a separate preview | Build and both React route/asset checks pass; source files remain on disk | approved change |
| Booking API | Existing authenticated API routes | Add a protected demo-payment confirmation route and additive payment metadata | Persist a clearly labeled demo payment state for the requested checkout flow | Client-only fake payment state; real gateway (not requested and requires provider credentials) | 5 server tests pass; no real charge will be made | approved change |
| User-visible payment | No checkout/payment/receipt | Clearly labeled demo QR/counter flow, demo completion, downloadable PDF receipt marked “no payment processed” | User selected demo mode, payment after booking, and later requested a PDF receipt | Real payment provider; omit checkout | API authorization/persistence and PDF structure/content tests pass; browser presentation/download not exercised | approved change |
| Driver release | Driver UI and API allowed the booking owner or an admin to release a booking | No driver release control; API release is admin-only | Prevent releasing a spot without checkout | UI-only hiding; permit release after demo payment | Isolated MongoDB check: driver release denied before/after demo payment; admin release succeeds | approved change |
| Validation mode | Manual/local checks only | HTTP-only route checks, per user's choice | User declined browser recording in favor of HTTP validation | Recorded Playwright flow | Tool availability limitation recorded above | approved change |

