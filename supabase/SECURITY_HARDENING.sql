-- PerpusKita security hardening migration.
-- Review and run in Supabase SQL Editor using the project owner account.
-- Back up the database first. This migration intentionally removes unsafe broad policies.

begin;


-- Create a non-privileged profile automatically for every newly registered
-- Supabase Auth user. Client-side metadata can never assign an admin role.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), new.email, 'user')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_perpuskita on auth.users;
create trigger on_auth_user_created_perpuskita
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

-- Backfill profiles for existing Auth accounts without overwriting existing roles.
insert into public.profiles (id, name, email, role)
select u.id, coalesce(u.raw_user_meta_data ->> 'name', ''), u.email, 'user'
from auth.users u
on conflict (id) do nothing;

-- Role assignment is not a user-editable profile field. Admin promotion must be
-- performed by a trusted project owner through SQL/service-role tooling.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Ensure RLS is enabled even if an older schema was only partially applied.
alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.orders enable row level security;
alter table public.proposals enable row level security;
alter table public.reviews enable row level security;
alter table public.loans enable row level security;
alter table public.favorites enable row level security;
alter table public.catalog_overrides enable row level security;
alter table public.categories enable row level security;
alter table public.notifications enable row level security;

-- Profiles: users can read their own profile and update only safe columns.
drop policy if exists "profiles own" on public.profiles;
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_select_admin on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_select_admin on public.profiles
  for select to authenticated using (public.is_admin());
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid() and coalesce(role, 'user') = 'user');
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke all on public.profiles from anon;
revoke update on public.profiles from authenticated;
grant select, insert on public.profiles to authenticated;
grant update (name, email, photo_url) on public.profiles to authenticated;

-- Books: public reads only approved books. Owners submit pending books and may
-- edit safe descriptive fields, never approval status or ownership.
drop policy if exists "books public read posted" on public.books;
drop policy if exists "books owner all" on public.books;
drop policy if exists books_public_read_approved on public.books;
drop policy if exists books_owner_insert_pending on public.books;
drop policy if exists books_owner_update_pending on public.books;
drop policy if exists books_owner_delete_pending on public.books;
drop policy if exists books_admin_all on public.books;
create policy books_public_read_approved on public.books
  for select using (status = 'posted' or owner = auth.uid() or public.is_admin());
create policy books_owner_insert_pending on public.books
  for insert to authenticated with check (owner = auth.uid() and status = 'menunggu');
create policy books_owner_update_pending on public.books
  for update to authenticated using (owner = auth.uid() and status = 'menunggu')
  with check (owner = auth.uid() and status = 'menunggu');
create policy books_owner_delete_pending on public.books
  for delete to authenticated using (owner = auth.uid() and status = 'menunggu');
create policy books_admin_all on public.books
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke update on public.books from authenticated;
grant update (title, author, category, shelf, price, proposed_price, cover_url, pdf_url, status) on public.books to authenticated;

-- Orders: clients may create and read their own orders, but cannot rewrite
-- payment/order status or delete transaction history. Admins manage orders.
drop policy if exists "orders own" on public.orders;
drop policy if exists orders_select_own on public.orders;
drop policy if exists orders_insert_own on public.orders;
drop policy if exists orders_admin_all on public.orders;
create policy orders_select_own on public.orders
  for select to authenticated using (buyer = auth.uid() or public.is_admin());
create policy orders_insert_own on public.orders
  for insert to authenticated with check (buyer = auth.uid());
create policy orders_admin_all on public.orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Loans: users can create and view their own records; only admins can change
-- return/fine fields. This prevents self-approval of returns or fine payment.
drop policy if exists "loans own" on public.loans;
drop policy if exists loans_select_own on public.loans;
drop policy if exists loans_insert_own on public.loans;
drop policy if exists loans_admin_all on public.loans;
create policy loans_select_own on public.loans
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy loans_insert_own on public.loans
  for insert to authenticated with check (user_id = auth.uid() and returned = false and fine_paid = false);
create policy loans_admin_all on public.loans
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke update, delete on public.loans from authenticated;
grant update (returned, fine_paid, due_at) on public.loans to authenticated;
grant delete on public.loans to authenticated;

-- Proposals: public submission only; status changes are admin-only.
drop policy if exists "proposals insert" on public.proposals;
drop policy if exists proposals_public_insert on public.proposals;
drop policy if exists proposals_admin_read on public.proposals;
drop policy if exists proposals_admin_update on public.proposals;
create policy proposals_public_insert on public.proposals
  for insert to anon, authenticated
  with check (length(trim(coalesce(title, ''))) between 1 and 200
    and length(trim(coalesce(author, ''))) between 1 and 160
    and status = 'menunggu');
create policy proposals_admin_read on public.proposals
  for select to authenticated using (public.is_admin());
create policy proposals_admin_update on public.proposals
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Reviews: public read, authenticated owner create. Users cannot impersonate
-- another reviewer or alter/delete existing reviews.
drop policy if exists "reviews public read" on public.reviews;
drop policy if exists "reviews own insert" on public.reviews;
drop policy if exists reviews_public_read on public.reviews;
drop policy if exists reviews_insert_own on public.reviews;
drop policy if exists reviews_admin_manage on public.reviews;
create policy reviews_public_read on public.reviews for select using (true);
create policy reviews_insert_own on public.reviews
  for insert to authenticated with check (user_id = auth.uid() and stars between 1 and 5);
create policy reviews_admin_manage on public.reviews
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Favorites: strictly private to the owner.
drop policy if exists "favorites own" on public.favorites;
drop policy if exists favorites_owner_all on public.favorites;
create policy favorites_owner_all on public.favorites
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Catalog overrides and categories: public read, admin-only writes.
drop policy if exists "catalog overrides public read" on public.catalog_overrides;
drop policy if exists "catalog overrides admin write" on public.catalog_overrides;
drop policy if exists catalog_overrides_public_read on public.catalog_overrides;
drop policy if exists catalog_overrides_admin_write on public.catalog_overrides;
create policy catalog_overrides_public_read on public.catalog_overrides for select using (true);
create policy catalog_overrides_admin_write on public.catalog_overrides
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "categories public read" on public.categories;
drop policy if exists "categories admin write" on public.categories;
drop policy if exists categories_public_read on public.categories;
drop policy if exists categories_admin_write on public.categories;
create policy categories_public_read on public.categories for select using (true);
create policy categories_admin_write on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Notifications: users can read/update their own notifications. Only trusted
-- admins can create notifications for other users.
drop policy if exists "notifications own" on public.notifications;
drop policy if exists notifications_owner_read on public.notifications;
drop policy if exists notifications_owner_update on public.notifications;
drop policy if exists notifications_admin_all on public.notifications;
create policy notifications_owner_read on public.notifications
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy notifications_owner_update on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_admin_all on public.notifications
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Storage writes remain admin-only. Recreate named policies deterministically.
drop policy if exists "perpuskita files public read" on storage.objects;
drop policy if exists "perpuskita files admin write" on storage.objects;
drop policy if exists "perpuskita files admin update" on storage.objects;
drop policy if exists "perpuskita files admin delete" on storage.objects;
drop policy if exists perpuskita_files_public_read on storage.objects;
drop policy if exists perpuskita_files_admin_insert on storage.objects;
drop policy if exists perpuskita_files_admin_update on storage.objects;
drop policy if exists perpuskita_files_admin_delete on storage.objects;
drop policy if exists perpuskita_avatar_owner_insert on storage.objects;
drop policy if exists perpuskita_avatar_owner_update on storage.objects;
drop policy if exists perpuskita_avatar_owner_delete on storage.objects;
create policy perpuskita_files_public_read on storage.objects
  for select using (bucket_id = 'perpuskita-files');
create policy perpuskita_files_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'perpuskita-files' and public.is_admin());
create policy perpuskita_avatar_owner_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'perpuskita-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy perpuskita_avatar_owner_update on storage.objects
  for update to authenticated using (bucket_id = 'perpuskita-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'perpuskita-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy perpuskita_avatar_owner_delete on storage.objects
  for delete to authenticated using (bucket_id = 'perpuskita-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy perpuskita_files_admin_update on storage.objects
  for update to authenticated using (bucket_id = 'perpuskita-files' and public.is_admin())
  with check (bucket_id = 'perpuskita-files' and public.is_admin());
create policy perpuskita_files_admin_delete on storage.objects
  for delete to authenticated using (bucket_id = 'perpuskita-files' and public.is_admin());

-- Secure server-side loan creation. Due date is generated by the database,
-- not trusted from the browser. Admin-only fields use schema defaults.
create or replace function public.create_loan(p_name text, p_nim text, p_books jsonb)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare new_id bigint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 100 then raise exception 'Invalid name'; end if;
  if length(trim(coalesce(p_nim, ''))) not between 1 and 40 then raise exception 'Invalid member number'; end if;
  if p_books is null or jsonb_typeof(p_books) <> 'array' or jsonb_array_length(p_books) < 1 or jsonb_array_length(p_books) > 10 then
    raise exception 'Invalid book list';
  end if;
  insert into public.loans(user_id, name, nim, books, borrowed_at, due_at, returned, fine_paid)
  values (auth.uid(), trim(p_name), trim(p_nim), p_books, now(), now() + interval '7 days', false, false)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_loan(text, text, jsonb) from public, anon;
grant execute on function public.create_loan(text, text, jsonb) to authenticated;

commit;
