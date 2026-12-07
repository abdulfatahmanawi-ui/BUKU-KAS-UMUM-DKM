-- ============================================================
-- AKUN PETUGAS QURBAN
-- Petugas hanya dapat mengelola menu Qurban (peserta, penerima,
-- scan kupon). Tidak dapat mengubah Kas DKM, Pembangunan, PHBI,
-- UPZ, Profil, maupun pengurus.
-- Aman dijalankan berulang kali. Jalankan di Supabase > SQL Editor.
-- ============================================================

-- 1) Daftar petugas qurban
create table if not exists public.qurban_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.qurban_staff enable row level security;

drop policy if exists qurban_staff_read_own on public.qurban_staff;
create policy qurban_staff_read_own
on public.qurban_staff for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.qurban_staff to authenticated;

-- 2) Daftar akun yang boleh mengelola qurban = admin + petugas qurban
create or replace view public.qurban_access
with (security_invoker = true) as
  select user_id from public.admin_users
  union
  select user_id from public.qurban_staff;

grant select on public.qurban_access to authenticated;

-- 3) Arahkan policy & fungsi tabel qurban_* dari admin_users ke qurban_access.
--    Hanya objek yang namanya diawali "qurban" yang disentuh,
--    tabel kas/UPZ/profil tidak berubah.
do $$
declare
  r record;
  def text;
  stmt text;
begin
  -- Policy RLS
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and tablename like 'qurban%'
      and tablename <> 'qurban_staff'
      and (coalesce(qual, '') like '%admin_users%' or coalesce(with_check, '') like '%admin_users%')
  loop
    stmt := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if r.qual is not null then
      stmt := stmt || ' using (' || replace(r.qual, 'admin_users', 'qurban_access') || ')';
    end if;
    if r.with_check is not null then
      stmt := stmt || ' with check (' || replace(r.with_check, 'admin_users', 'qurban_access') || ')';
    end if;
    execute stmt;
    raise notice 'Policy diperbarui: %.%', r.tablename, r.policyname;
  end loop;

  -- Fungsi (misal qurban_scan_kupon)
  for r in
    select p.oid, p.proname
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname like 'qurban%'
      and p.proname not like 'qurban_staff%'
      and p.prokind = 'f'
  loop
    def := pg_get_functiondef(r.oid);
    if def like '%admin_users%' then
      execute replace(def, 'admin_users', 'qurban_access');
      raise notice 'Fungsi diperbarui: %', r.proname;
    end if;
  end loop;
end $$;

-- 3b) Pengelolaan petugas dari aplikasi (khusus admin kas).
--     Hanya akun di admin_users yang boleh memanggil fungsi ini.
create or replace function public.qurban_staff_daftar()
returns table (user_id uuid, email text, created_at timestamptz)
language plpgsql
security definer
set search_path = public, auth
as $f$
begin
  if not exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())) then
    return;
  end if;
  return query
    select s.user_id, u.email::text, s.created_at
    from public.qurban_staff s
    join auth.users u on u.id = s.user_id
    order by s.created_at desc;
end;
$f$;

create or replace function public.qurban_staff_tambah(p_email text)
returns json
language plpgsql
security definer
set search_path = public, auth
as $f$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())) then
    return json_build_object('status', 'ditolak', 'pesan', 'Hanya admin yang dapat menambah petugas.');
  end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_id is null then
    return json_build_object('status', 'tidak_ada', 'pesan', 'Akun belum terdaftar. Jika Supabase meminta konfirmasi email, matikan Confirm email lalu coba lagi.');
  end if;
  if exists (select 1 from public.admin_users where user_id = v_id) then
    return json_build_object('status', 'ditolak', 'pesan', 'Email ini sudah menjadi admin kas.');
  end if;
  -- Langsung aktif agar petugas dapat login tanpa verifikasi email.
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = v_id;
  insert into public.qurban_staff (user_id) values (v_id) on conflict (user_id) do nothing;
  return json_build_object('status', 'ok');
end;
$f$;

create or replace function public.qurban_staff_hapus(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $f$
begin
  if not exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())) then
    raise exception 'Hanya admin yang dapat mencabut akses petugas.';
  end if;
  delete from public.qurban_staff where user_id = p_user_id;
end;
$f$;

revoke all on function public.qurban_staff_daftar() from public, anon;
revoke all on function public.qurban_staff_tambah(text) from public, anon;
revoke all on function public.qurban_staff_hapus(uuid) from public, anon;
grant execute on function public.qurban_staff_daftar() to authenticated;
grant execute on function public.qurban_staff_tambah(text) to authenticated;
grant execute on function public.qurban_staff_hapus(uuid) to authenticated;

-- 4) (OPSIONAL) DAFTARKAN PETUGAS LEWAT SQL. Dengan fitur di aplikasi, langkah ini tidak perlu.
--    a. Buat akun dulu di Supabase > Authentication > Users > Add user
--       (isi email + password, centang Auto Confirm User).
--    b. Ganti email di bawah lalu jalankan.
insert into public.qurban_staff (user_id)
select id from auth.users where email = 'petugas.qurban@contoh.com'
on conflict (user_id) do nothing;

-- Cek hasil (harus muncul 1 baris per petugas)
-- select u.email, s.created_at
-- from public.qurban_staff s join auth.users u on u.id = s.user_id;

-- Mencabut akses petugas:
-- delete from public.qurban_staff
-- where user_id = (select id from auth.users where email = 'petugas.qurban@contoh.com');
