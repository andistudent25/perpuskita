-- PerpusKita Supabase schema (jalankan di SQL Editor)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text, email text, role text default 'user', photo_url text,
  created_at timestamptz default now()
);
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users(id), title text not null, author text,
  category text, shelf text, price int default 0, proposed_price int,
  status text default 'menunggu', cover_url text, pdf_url text,
  created_at timestamptz default now()
);
create table if not exists public.orders (
  id bigint generated always as identity primary key,
  buyer uuid references auth.users(id), email text, books jsonb,
  total int, status text default 'menunggu', created_at timestamptz default now()
);
create table if not exists public.proposals (
  id bigint generated always as identity primary key,
  title text, author text, publisher text, reason text, proposer text,
  status text default 'menunggu', created_at timestamptz default now()
);
create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  book_id text, user_id uuid references auth.users(id), name text,
  stars int check (stars between 1 and 5), comment text,
  created_at timestamptz default now()
);
create table if not exists public.loans (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id), name text, nim text,
  books jsonb, borrowed_at timestamptz default now(), due_at timestamptz,
  returned boolean default false, fine_paid boolean default false
);
alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.orders enable row level security;
alter table public.proposals enable row level security;
alter table public.reviews enable row level security;
alter table public.loans enable row level security;
create policy "books public read posted" on public.books for select using (status = 'posted');
create policy "books owner all" on public.books for all using (auth.uid() = owner);
create policy "reviews public read" on public.reviews for select using (true);
create policy "reviews own insert" on public.reviews for insert with check (auth.uid() = user_id);
create policy "orders own" on public.orders for all using (auth.uid() = buyer);
create policy "proposals insert" on public.proposals for insert with check (true);
create policy "loans own" on public.loans for all using (auth.uid() = user_id);
create policy "profiles own" on public.profiles for all using (auth.uid() = id);

create or replace function public.is_admin() returns boolean language sql security definer as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

-- catalog_overrides (dipakai Kelola Buku admin)
create table if not exists public.catalog_overrides (
  book_id text primary key, price int, discount int default 0,
  hidden boolean default false
);
alter table public.catalog_overrides enable row level security;
create policy "catalog overrides public read" on public.catalog_overrides for select using (true);
create policy "catalog overrides admin write" on public.catalog_overrides for all using (public.is_admin());
grant select on public.catalog_overrides to anon, authenticated;
grant insert, update, delete on public.catalog_overrides to authenticated;

-- Storage bucket perpuskita-files: buat bucket publik di dashboard,
-- lalu policy: baca publik, tulis/ubah/hapus hanya admin.
create policy "perpuskita files public read" on storage.objects for select using (bucket_id = 'perpuskita-files');
create policy "perpuskita files admin write" on storage.objects for insert with check (bucket_id = 'perpuskita-files' and public.is_admin());
create policy "perpuskita files admin update" on storage.objects for update using (bucket_id = 'perpuskita-files' and public.is_admin());
create policy "perpuskita files admin delete" on storage.objects for delete using (bucket_id = 'perpuskita-files' and public.is_admin());

create table if not exists public.favorites (
  user_id uuid references auth.users(id), book_id text, book jsonb,
  primary key (user_id, book_id)
);
alter table public.favorites enable row level security;
create policy "favorites own" on public.favorites for all using (auth.uid() = user_id);
create table if not exists public.categories (
  name text primary key, block text
);
alter table public.categories enable row level security;
create policy "categories public read" on public.categories for select using (true);
create policy "categories admin write" on public.categories for all using (public.is_admin());

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  message text not null,
  status text not null default 'Baru',
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
create policy "notifications own" on public.notifications for all to authenticated using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
grant select, insert, update, delete on public.notifications to authenticated;

-- REMEDIASI SEC-01..05: policy terpisah, role hanya admin
drop policy if exists "profiles own" on public.profiles;
drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles select own or admin" on public.profiles for select to authenticated using (auth.uid()=id or public.is_admin());
create policy "profiles insert own user" on public.profiles for insert to authenticated with check (auth.uid()=id and role='user');
create policy "profiles update own safe" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id and role=(select role from public.profiles where id=auth.uid()));
create policy "profiles admin update" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke update on public.profiles from authenticated;
grant update(name,email,photo_url) on public.profiles to authenticated;
-- admin role change via policy above requires column grant:
grant update(role) on public.profiles to authenticated;
