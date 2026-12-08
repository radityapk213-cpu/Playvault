-- PLAYVAULT GAMING V2 — jalankan seluruh file ini di Supabase SQL Editor.
-- Catatan: jangan pernah menggunakan service_role key pada frontend.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  platform text not null check (platform in ('PS1','PS2','PS3','PSP','PC','Android','Nintendo')),
  genre text,
  year integer check (year is null or year between 1970 and 2100),
  rating numeric(2,1) not null default 0 check (rating between 0 and 5),
  file_size text,
  file_format text,
  cover_url text,
  description text,
  instructions text,
  is_published boolean not null default false,
  is_featured boolean not null default false,
  download_count bigint not null default 0 check (download_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.download_links (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  link_type text not null check (link_type in ('direct','external')),
  label text not null,
  url text not null check (url ~* '^https://'),
  created_at timestamptz not null default now()
);

create table if not exists public.download_events (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete cascade,
  link_id uuid references public.download_links(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists games_published_created_idx on public.games(is_published, created_at desc);
create index if not exists games_platform_idx on public.games(platform);
create index if not exists download_links_game_idx on public.download_links(game_id);
create index if not exists download_events_game_idx on public.download_events(game_id);

create or replace function public.is_playvault_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users au
    where au.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_playvault_admin() from public;
grant execute on function public.is_playvault_admin() to authenticated;

alter table public.admin_users enable row level security;
alter table public.games enable row level security;
alter table public.download_links enable row level security;
alter table public.download_events enable row level security;

drop policy if exists "admin can read own admin row" on public.admin_users;
create policy "admin can read own admin row" on public.admin_users
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "public read published games" on public.games;
create policy "public read published games" on public.games
for select to anon, authenticated using (is_published = true or public.is_playvault_admin());

drop policy if exists "admin insert games" on public.games;
create policy "admin insert games" on public.games
for insert to authenticated with check (public.is_playvault_admin());

drop policy if exists "admin update games" on public.games;
create policy "admin update games" on public.games
for update to authenticated using (public.is_playvault_admin()) with check (public.is_playvault_admin());

drop policy if exists "admin delete games" on public.games;
create policy "admin delete games" on public.games
for delete to authenticated using (public.is_playvault_admin());

drop policy if exists "public read links for published games" on public.download_links;
create policy "public read links for published games" on public.download_links
for select to anon, authenticated using (
  exists (select 1 from public.games g where g.id = game_id and g.is_published = true)
  or public.is_playvault_admin()
);

drop policy if exists "admin insert download links" on public.download_links;
create policy "admin insert download links" on public.download_links
for insert to authenticated with check (public.is_playvault_admin());

drop policy if exists "admin update download links" on public.download_links;
create policy "admin update download links" on public.download_links
for update to authenticated using (public.is_playvault_admin()) with check (public.is_playvault_admin());

drop policy if exists "admin delete download links" on public.download_links;
create policy "admin delete download links" on public.download_links
for delete to authenticated using (public.is_playvault_admin());

-- Pengunjung tidak diberi akses INSERT langsung ke download_events.
-- Fungsi ini hanya mencatat klik untuk link game yang sedang dipublikasikan.
create or replace function public.record_download(p_link_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game_id uuid;
begin
  select dl.game_id into v_game_id
  from public.download_links dl
  join public.games g on g.id = dl.game_id
  where dl.id = p_link_id and g.is_published = true;

  if v_game_id is null then
    return false;
  end if;

  insert into public.download_events(game_id, link_id)
  values (v_game_id, p_link_id);

  update public.games
  set download_count = download_count + 1,
      updated_at = now()
  where id = v_game_id;

  return true;
end;
$$;

revoke all on function public.record_download(uuid) from public;
grant execute on function public.record_download(uuid) to anon, authenticated;

-- Supabase Storage bucket untuk cover game (gambar publik, upload hanya admin).
insert into storage.buckets (id, name, public)
values ('game-covers', 'game-covers', true)
on conflict (id) do update set public = true;

drop policy if exists "public view game covers" on storage.objects;
create policy "public view game covers" on storage.objects
for select to anon, authenticated using (bucket_id = 'game-covers');

drop policy if exists "admin upload game covers" on storage.objects;
create policy "admin upload game covers" on storage.objects
for insert to authenticated with check (bucket_id = 'game-covers' and public.is_playvault_admin());

drop policy if exists "admin update game covers" on storage.objects;
create policy "admin update game covers" on storage.objects
for update to authenticated using (bucket_id = 'game-covers' and public.is_playvault_admin())
with check (bucket_id = 'game-covers' and public.is_playvault_admin());

drop policy if exists "admin delete game covers" on storage.objects;
create policy "admin delete game covers" on storage.objects
for delete to authenticated using (bucket_id = 'game-covers' and public.is_playvault_admin());

-- Setelah membuat user di Authentication > Users, salin UUID user tersebut,
-- lalu jalankan query berikut secara manual (ganti UUID):
-- insert into public.admin_users(user_id) values ('UUID_USER_ADMIN_ANDA');
-- Jangan membuat policy yang mengizinkan user mendaftarkan dirinya sendiri sebagai admin.

-- Berikan hak akses tabel ke role yang digunakan Supabase API.
grant select on public.games, public.download_links to anon, authenticated;
grant insert, update, delete on public.games, public.download_links to authenticated;
grant select on public.admin_users to authenticated;
grant select on public.download_events to authenticated;
grant usage, select on sequence public.download_events_id_seq to authenticated;
