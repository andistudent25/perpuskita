-- Run after SECURITY_HARDENING.sql in Supabase SQL Editor.
-- These are read-only checks; inspect returned rows and expected values.

-- 1) Verify RLS is enabled on all application tables.
select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('profiles','books','orders','proposals','reviews','loans',
                    'favorites','catalog_overrides','categories','notifications')
order by tablename;

-- 2) Review active policies; unexpected broad policies must be investigated.
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public','storage')
  and (tablename in ('profiles','books','orders','proposals','reviews','loans',
                     'favorites','catalog_overrides','categories','notifications')
       or (schemaname = 'storage' and tablename = 'objects'))
order by schemaname, tablename, policyname;

-- 3) Confirm authenticated users cannot update profile role through column grants.
select grantee, table_name, column_name, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'profiles'
  and grantee = 'authenticated'
order by column_name, privilege_type;

-- 4) Confirm the signup trigger exists.
select trigger_name, event_object_schema, event_object_table, action_timing, event_manipulation
from information_schema.triggers
where trigger_schema = 'auth' and event_object_table = 'users'
  and trigger_name = 'on_auth_user_created_perpuskita';

-- 5) Confirm security-definer functions have a pinned search_path.
select n.nspname as schema_name, p.proname, p.prosecdef,
       array_to_string(p.proconfig, ',') as function_config
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('is_admin','handle_new_auth_user','create_loan');
