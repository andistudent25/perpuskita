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
