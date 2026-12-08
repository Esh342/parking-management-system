# Migration incomplete — React is connected to the existing dashboard URLs

## What changed

- The React driver/admin app is now served at the project's existing `/parking.html` and `/admin.html` URLs. The same app remains available at `/react-app/`.
- The existing `/` landing page and `/login.html` remain unchanged. The login redirects to the dashboard URLs after authentication; the React app uses the existing `parkease_session` sessionStorage contract and Express APIs.
- The driver category filter retains its selection for the browser tab, matching the prior screen.
- Original driver/admin HTML, scripts, and styles remain on disk. Express startup and backend API routes were not replaced.
- If the React build is missing, the dashboard URLs return an explicit HTTP 503 message explaining how to build it.
- The React brand links now return to the project's root landing page.
- Fixed checkout route parsing: the booking ID is now read from the ID segment rather than the `payment` path segment.
- Receipts now download as PDFs explicitly marked as simulated, with no payment processed.
- Removed driver release controls and restricted `DELETE /api/bookings/:id` to admins, including direct API requests. The admin release action remains available.

## Direct validation evidence

- `npm run build` passed from the project root.
- Root React helper tests: 3 passed, including method/step and encoded-ID parsing for checkout routes.
- Server tests: 5 passed.
- The final admin-only middleware version and release authorization still require a fresh backend test/API check before handoff.
- The updated Express server started on port 3000 and connected to MongoDB.
- `/`, `/login.html`, and `/react-app/` returned HTTP 200.
- `/parking.html` and `/admin.html` returned the React entry (`id="root"`); their built JS and CSS assets returned HTTP 200.
- Unauthenticated `GET /api/bookings/pricing` returned HTTP 401.
- An isolated temporary MongoDB database verified the demo-payment API: a non-owner was rejected with HTTP 403; the owner could record a demo payment; repeating payment was idempotent; and the active-bookings API returned the saved payment state. The temporary database was dropped after the check.
- Direct source-state baseline evidence is recorded in `inventory.md`; it is not a persisted runtime-validation baseline.

## Contract changes

| Contract | Source value | Target value | Why required | Alternatives considered | Validation evidence | Approval status |
|---|---|---|---|---|---|---|
| Driver/admin UI routes | Static pages at `/parking.html` and `/admin.html` | React app at those same URLs and `/react-app/` | User explicitly asked to connect React to the active project | Keep React as a separate preview | Both dashboard URLs return the React root and built assets; original files retained | approved change |
| Frontend build | No root frontend package or build | React 19 + Vite 6 build under `public/react-app/` | JSX and modular React source need a build pipeline | CDN React; separate server | Production build passes; Node floor remains `>=18` | approved change |
| Backend startup | `server/npm start` runs Express | Unchanged; Express serves React output and retains existing APIs | Preserve deployment and server behavior | Replace Express or introduce a second app server | Updated server started and connected to MongoDB | preserved |
| Node runtime floor | Backend supports Node `>=18` | Keep `>=18` | Avoid an unnecessary runtime increase | Raise to a newer Vite runtime floor | Vite 6 build passes on Node 24; Node 18 itself was not available for a minimum-runtime run | preserved |
| Payment behavior | No payment endpoint or payment state | Owner-authorized demo state only; no real charge | Satisfy the requested checkout/receipt flow without claiming a real transaction | Client-only state; real payment provider | Isolated API check passed authorization, persistence, and idempotency; 5 server tests pass | approved change |
| Payment receipt | None | Downloadable PDF receipt clearly marked demo/no charge | User explicitly requested PDF receipt download | Text receipt; PDF dependency | PDF structure/content tests pass; browser download not exercised | approved change |
| Driver release | Driver UI and API allowed owner or admin release | Remove driver release controls and restrict release API to admins | Prevent drivers freeing a booked spot without checkout | UI-only hiding | Final `requireRole('admin')` middleware version still needs a fresh test/API check | approved change |
| Validation contract | Manual checks; no persisted validation plan | 9-assertion eval plan for tests, build, routes, and protected API | Make project checks replayable | HTTP-only direct checks | Plan parses and direct checks pass, but required runtime-validation tool was unavailable | blocked |

## Remaining blockers

- `typescript_validate_runtime` is not available in the active tool catalog, so no fresh persisted standalone result exists for the updated plan.
- Browser interaction checks for login, booking/photo upload, checkout choice, QR presentation, and receipt download were not run; the earlier validation choice was HTTP-only.
- Fresh backend tests and API release authorization checks are required for the final `requireRole('admin')` middleware change.
- The source driver/admin files remain in the project as rollback material; they are no longer served by their normal URLs.

The route integration and direct checks pass, but the migration remains **incomplete** until the persisted runtime-validation plan can be replayed and the user-facing flow is reviewed.
