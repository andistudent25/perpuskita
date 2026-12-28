-- ============================================================
-- AUDIT_FIX_20261227.sql — migrasi perbaikan audit PerpusKita.
-- Idempotent: aman dijalankan berulang di SQL Editor Supabase.
-- Jalankan SEKALI bersama pemilik sebelum deploy kode perbaikan.
-- Tidak menghapus data apa pun.
-- ============================================================

-- ---------- Kolom tambahan ----------
alter table public.profiles add column if not exists photo_url text;
alter table public.profiles add column if not exists status text default 'aktif';
alter table public.profiles add column if not exists nim text;
alter table public.loans add column if not exists fine_status text default 'belum';
alter table public.loans add column if not exists extended boolean default false;
alter table public.loans add column if not exists returned_at timestamptz;
alter table public.catalog_overrides add column if not exists discount int default 0;
alter table public.catalog_overrides add column if not exists title_override text;
alter table public.catalog_overrides add column if not exists cover_url text;
alter table public.catalog_overrides add column if not exists pdf_url text;
alter table public.orders add column if not exists user_id uuid references auth.users(id);
alter table public.orders add column if not exists payment_method text default 'QRIS';
alter table public.orders add column if not exists note text;

-- Samakan nilai status profil lama.
update public.profiles set status = 'aktif' where status in ('active', 'AKTIF') or status is null;
update public.profiles set status = 'diblokir' where status in ('blocked', 'DIBLOKIR', 'blokir');

-- ---------- Tabel settings ----------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now()
);
alter table public.settings enable row level security;
drop policy if exists audit_settings_public_read on public.settings;
create policy audit_settings_public_read on public.settings
  for select using (true);
drop policy if exists audit_settings_admin_write on public.settings;
create policy audit_settings_admin_write on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.settings (key, value) values
  ('libraryName', '"PerpusKita"'), ('loanDays', '14'), ('finePerDay', '1000'),
  ('openHours', '"08.00-16.00 WIB"'), ('announcement', '""'), ('maintenance', 'false')
on conflict (key) do nothing;

-- ---------- Proposals: pengusul boleh membaca usulannya ----------
drop policy if exists audit_proposals_own_read on public.proposals;
create policy audit_proposals_own_read on public.proposals
  for select to authenticated using (proposed_by = auth.uid() or public.is_admin());
drop policy if exists audit_proposals_admin_delete on public.proposals;
create policy audit_proposals_admin_delete on public.proposals
  for delete to authenticated using (public.is_admin());

-- ---------- Reviews: pemilik boleh ubah/hapus ulasannya ----------
drop policy if exists audit_reviews_own_update on public.reviews;
create policy audit_reviews_own_update on public.reviews
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists audit_reviews_own_delete on public.reviews;
create policy audit_reviews_own_delete on public.reviews
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- ---------- Loans/orders: pemilik boleh memperbarui miliknya ----------
drop policy if exists audit_loans_own_update on public.loans;
create policy audit_loans_own_update on public.loans
  for update to authenticated using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
drop policy if exists audit_orders_own_update on public.orders;
create policy audit_orders_own_update on public.orders
  for update to authenticated using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- ---------- Notifikasi ke penerima lain (fungsi aman) ----------
create or replace function public.notify_admins(p_message text, p_type text default 'info')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Harus masuk terlebih dahulu'; end if;
  insert into public.notifications (user_id, message, type, status)
  select id, left(p_message, 500), coalesce(p_type, 'info'), 'unread'
  from public.profiles where role = 'admin';
end $$;
create or replace function public.notify_user(p_user_id uuid, p_message text, p_type text default 'info')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Harus masuk terlebih dahulu'; end if;
  if p_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Tidak berizin mengirim notifikasi ke pengguna lain';
  end if;
  insert into public.notifications (user_id, message, type, status)
  values (p_user_id, left(p_message, 500), coalesce(p_type, 'info'), 'unread');
end $$;
revoke all on function public.notify_admins(text, text) from public;
revoke all on function public.notify_user(uuid, text, text) from public;
grant execute on function public.notify_admins(text, text) to authenticated;
grant execute on function public.notify_user(uuid, text, text) to authenticated;

-- ---------- create_loan RPC (kompatibilitas pemanggil lama) ----------
create or replace function public.create_loan(p_name text, p_nim text, p_books jsonb, p_days int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_days int;
begin
  if auth.uid() is null then raise exception 'Harus masuk terlebih dahulu'; end if;
  select coalesce((value)::int, 7) into v_days from public.settings where key = 'loanDays';
  v_days := greatest(1, coalesce(p_days, v_days, 7));
  insert into public.loans (user_id, name, nim, books, due_at, returned, fine_paid, fine_status)
  values (auth.uid(), left(p_name, 100), left(p_nim, 40), coalesce(p_books, '[]'::jsonb),
          now() + make_interval(days => v_days), false, false, 'belum')
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_loan(text, text, jsonb, int) from public;
grant execute on function public.create_loan(text, text, jsonb, int) to authenticated;

-- ---------- Kategori awal (hanya bila belum ada) ----------
insert into public.categories (name)
select v.name from (values ('Pemrograman'), ('Sains'), ('Sejarah'), ('Fiksi'), ('Sastra'), ('Koleksi Umum')) as v(name)
where not exists (select 1 from public.categories c where lower(c.name) = lower(v.name));

-- ---------- Storage bucket private perpuskita-files ----------
-- Sampul boleh dibaca publik (signed URL tetap dipakai aplikasi);
-- PDF hanya pemilik folder, admin, atau pembeli pesanan selesai
-- yang snapshot bukunya memuat path PDF tersebut.
drop policy if exists audit_files_cover_read on storage.objects;
create policy audit_files_cover_read on storage.objects
  for select using (bucket_id = 'perpuskita-files' and name like '%/cover-%');
drop policy if exists audit_files_owner_read on storage.objects;
create policy audit_files_owner_read on storage.objects
  for select to authenticated using (
    bucket_id = 'perpuskita-files' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.books b
        where b.pdf_url = name and b.status = 'posted' and coalesce(b.price, 0) = 0
      )
      or exists (
        select 1 from public.orders o
        where o.user_id = auth.uid() and o.status = 'selesai'
          and o.books @> jsonb_build_array(jsonb_build_object('pdfPath', name))
      )
    )
  );
drop policy if exists audit_files_owner_insert on storage.objects;
create policy audit_files_owner_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'perpuskita-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists audit_files_owner_update on storage.objects;
create policy audit_files_owner_update on storage.objects
  for update to authenticated using (
    bucket_id = 'perpuskita-files'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
drop policy if exists audit_files_owner_delete on storage.objects;
create policy audit_files_owner_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'perpuskita-files'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- Selesai. Verifikasi cepat (opsional, read-only):
-- select key, value from public.settings;
-- select proname from pg_proc where pronamespace = 'public'::regnamespace;
