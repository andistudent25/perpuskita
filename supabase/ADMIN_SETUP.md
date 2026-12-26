# Supabase administrator setup

1. Create/confirm the `perpuskita-files` Storage bucket. The current frontend uses public URLs for avatars/covers; configure public read only if that is intended for your content.
2. Back up the database and review all existing RLS policies before applying `SECURITY_HARDENING.sql`.
3. Run `SECURITY_HARDENING.sql` in Supabase SQL Editor as the project owner.
4. Run `SECURITY_VERIFICATION.sql` and inspect the result. No unexpected broad policies should remain on the listed tables.
5. Promote the first administrator only from a trusted project-owner SQL session, after confirming the exact account email:

```sql
update public.profiles
set role = 'admin'
where email = 'CONFIRMED_ADMIN_EMAIL';
```

Replace the placeholder with the exact email. Never expose a service-role key in React/Vite, browser storage, or `VITE_*` variables.

The admin dashboard user directory is intentionally read-only in this build. Creating/deleting Auth users and changing roles should be implemented with a separately authenticated Supabase Edge Function using service-role credentials stored only as server-side secrets, with strict authorization and audit logging.
