-- ============================================================
-- BANNER DASHBOARD: foto masjid untuk latar sapaan
-- Aman: hanya menambah 2 kolom kosong pada tabel mosque_profile.
-- Tidak mengubah/menghapus transaksi, akun admin, atau data lain.
-- Jalankan sekali di Supabase > SQL Editor > New Query.
-- Syarat: supabase-profile-migration.sql sudah pernah dijalankan
-- (bucket 'mosque-assets' dan izin upload admin sudah ada).
-- ============================================================
alter table public.mosque_profile add column if not exists banner_url text;
alter table public.mosque_profile add column if not exists banner_path text;
