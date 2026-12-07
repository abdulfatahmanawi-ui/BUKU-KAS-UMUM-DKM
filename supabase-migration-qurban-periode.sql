-- Menambah kolom periode penyembelihan pada peserta qurban.
-- 1 ekor sapi = 7 peserta; 14 peserta dibagi ke Periode 1 dan Periode 2.
-- Nilai: 1, 2, atau NULL (belum ditentukan). Aman dijalankan berulang kali.
alter table public.qurban_peserta
  add column if not exists periode smallint;

alter table public.qurban_peserta
  drop constraint if exists qurban_peserta_periode_check;
alter table public.qurban_peserta
  add constraint qurban_peserta_periode_check
  check (periode is null or periode between 1 and 2);
