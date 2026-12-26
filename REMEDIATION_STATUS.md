# PerpusKita Full Remediation — Status & Verification

## Source changes applied

- Replaced localStorage-backed account/password fallback with Supabase Auth-only sign-in, registration, OTP verification, and sign-out.
- Client role is loaded only from `profiles.role`; missing profile defaults to `user`.
- Removed client-side account generation/role changes from the admin user list; it is now a Supabase-backed read-only directory. Role promotion is reserved for trusted project-owner operations.
- Password change verifies the current password through Supabase Auth before updating it.
- User cart, loan draft, and favorites browser storage are namespaced by authenticated user ID.
- CSV export neutralizes spreadsheet formula prefixes.
- Profile updates allow name/photo only; password changes use Supabase Auth `updateUser`.
- Profile photos are validated as PNG/JPEG/WebP, limited to 2 MB, and uploaded to the user's own Storage folder.
- Removed implicit array-to-Supabase synchronization from `store.js`, which could replay stale records and create duplicate orders/loans/reviews.
- Replaced JSONPlaceholder form submission: proposals write to Supabase; loan creation uses the server-side `create_loan` RPC; checkout is intentionally blocked until server-side pricing and transaction validation exist.
- Service worker now caches only same-origin static assets; it does not cache navigation documents, API responses, authenticated pages, or cross-origin requests.
- Added responsive safety rules for narrow layouts, catalog grids, admin tables, and overflow.
- Added `supabase/SECURITY_HARDENING.sql` and read-only `supabase/SECURITY_VERIFICATION.sql`.

## Build verification

- Command: `node /mnt/data/perpuskita_audit/node_modules/vite/bin/vite.js build`
- Result: PASS — Vite 6.4.6 transformed 105 modules and built successfully.
- Remaining warning: Room3DPage chunk is approximately 584.81 kB minified (about 150.14 kB gzip). This is a performance warning, not a build failure.

## Not verified / requires project access

- The SQL migration has NOT been executed against the user's Supabase project.
- RLS behavior has NOT been tested against real anon/authenticated/admin JWTs.
- Storage bucket `perpuskita-files` must exist; policies do not create the bucket.
- Existing production data and old policies must be reviewed before applying migration. Run the migration first in a Supabase staging project; ensure the `perpuskita-files` Storage bucket exists and is configured for public reads if public book covers are intended.
- Admin profile promotion must be performed by the project owner in a trusted SQL session.
- Checkout is deliberately disabled pending a server-side product catalog and trusted price calculation.
- Mobile visual QA and real-device touch testing have not been run in this environment. Responsive CSS guardrails were added, but the original admin sidebar is not yet a true off-canvas drawer and needs visual QA/refinement.
- `npm audit`/dependency advisory scan was not completed because registry access was unavailable in the previous audit environment.

## Deployment warning

Do not deploy as production-ready until `SECURITY_HARDENING.sql` is reviewed and applied, `SECURITY_VERIFICATION.sql` results are checked, admin/user RLS tests pass, and the checkout flow has a secure server-side implementation.

## Additional verification (2026-12-26)

- Vite build after all source changes: PASS — 105 modules transformed; exit code 0.
- Three.js code split into its own vendor chunk. `Room3DPage` is now about 37.49 kB; `three-vendor` remains about 546.78 kB minified (136.05 kB gzip), so Vite still reports a chunk-size warning.
- `npm audit --offline --json`: local cache reports 0 advisories across 126 dependency entries. This is not a fresh online registry audit and should not be treated as proof that all packages are currently vulnerability-free.
- Static source scan: no JSONPlaceholder endpoint or frontend password-persistence implementation remains; the legacy local account/session keys are explicitly removed at app startup.
- SHA-256 duplicate scan of `src/`: 0 duplicate-content files.
- SQL syntax, live Supabase RLS, Storage policies, auth trigger, and cross-account isolation remain unverified until run against a staging Supabase project with test accounts.
