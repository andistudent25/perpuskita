# PerpusKita test evidence

| Check | Result | Scope / limitation |
|---|---|---|
| Vite production build | PASS | 105 modules; Vite CLI direct invocation |
| Three.js code splitting | PASS | Room3D page chunk reduced; vendor chunk still >500 kB |
| Source duplicate hash scan | PASS | `src/` contains no byte-identical files |
| JSONPlaceholder static scan | PASS | No active frontend endpoint remains |
| Password-in-localStorage static scan | PASS | AuthContext uses Supabase Auth; legacy keys cleared at startup |
| `npm audit --offline` | 0 advisories reported | Local cache only; not a fresh online advisory check |
| Supabase SQL migration | NOT RUN | Requires user's Supabase project and owner approval |
| Supabase RLS role-isolation tests | NOT RUN | Requires staging project and anon/user/admin JWTs |
| Storage upload tests | NOT RUN | Requires bucket and live policies |
| Mobile/desktop browser visual QA | NOT RUN | Requires browser/device access to running project |
| Checkout end-to-end | DISABLED | Server-side catalog/pricing/payment validation not implemented |

## Reproducible local checks

```bash
npm ci
npm run build
npm audit
```

Then in a staging Supabase project, back up first, run `supabase/SECURITY_HARDENING.sql`, and inspect all outputs from `supabase/SECURITY_VERIFICATION.sql`. Test at minimum: anonymous profile read/write, user self-role update, user A reading user B's profile/orders/loans/favorites, non-admin approval of a book, non-admin update of loan return/fine state, and admin management. Expected result for every unauthorized operation: denied by RLS/privileges.
