-- BerreX-only database schema.
-- IMPORTANT: Apply this file ONLY to the dedicated BerreX Supabase project.
-- Never apply it to Game4Gambia or SquashberryLibrary.
--
-- The BerreX project has its own auth.users pool. This trigger therefore only
-- creates BerreX members; it cannot register users in another application's DB.

create table if not exists public.berrex_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  app_slug text not null default 'berrex' check (app_slug = 'berrex'),
  membership_status text not null default 'active'
    check (membership_status in ('active', 'suspended', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.berrex_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Trader',
  avatar_index smallint not null default 0 check (avatar_index between 0 and 7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.berrex_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace_name text not null default 'My BerreX Desk',
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.berrex_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  title text not null,
  bias text not null check (bias in ('Bullish', 'Bearish', 'Neutral')),
  note text not null,
  created_at timestamptz not null default now()
);

create index if not exists berrex_ideas_owner_created_idx
  on public.berrex_ideas(user_id, created_at desc);

alter table public.berrex_members enable row level security;
alter table public.berrex_profiles enable row level security;
alter table public.berrex_workspaces enable row level security;
alter table public.berrex_ideas enable row level security;

-- Remove legacy policies from the original prototype schema. In particular,
-- the old authenticated-read policy allowed every signed-in user to read all ideas.
drop policy if exists "berrex workspace owner select" on public.berrex_workspaces;
drop policy if exists "berrex workspace owner insert" on public.berrex_workspaces;
drop policy if exists "berrex workspace owner update" on public.berrex_workspaces;
drop policy if exists "berrex ideas authenticated read" on public.berrex_ideas;
drop policy if exists "berrex ideas owner insert" on public.berrex_ideas;
drop policy if exists "berrex ideas owner update" on public.berrex_ideas;
drop policy if exists "berrex ideas owner delete" on public.berrex_ideas;

revoke all on public.berrex_members from anon, authenticated;
revoke all on public.berrex_profiles from anon, authenticated;
revoke all on public.berrex_workspaces from anon, authenticated;
revoke all on public.berrex_ideas from anon, authenticated;

grant select on public.berrex_members to authenticated;
grant select, update on public.berrex_profiles to authenticated;
grant select, insert, update, delete on public.berrex_workspaces to authenticated;
grant select, insert, update, delete on public.berrex_ideas to authenticated;

drop policy if exists "BerreX member reads own membership" on public.berrex_members;
create policy "BerreX member reads own membership"
  on public.berrex_members for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "BerreX profile reads own row" on public.berrex_profiles;
create policy "BerreX profile reads own row"
  on public.berrex_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "BerreX profile updates own row" on public.berrex_profiles;
create policy "BerreX profile updates own row"
  on public.berrex_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "BerreX workspace owner access" on public.berrex_workspaces;
create policy "BerreX workspace owner access"
  on public.berrex_workspaces for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "BerreX ideas owner access" on public.berrex_ideas;
create policy "BerreX ideas owner access"
  on public.berrex_ideas for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.berrex_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Trader'
  );

  insert into public.berrex_members(user_id, app_slug, membership_status)
  values (new.id, 'berrex', 'active')
  on conflict (user_id) do nothing;

  insert into public.berrex_profiles(user_id, display_name)
  values (new.id, v_display_name)
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        updated_at = now();

  insert into public.berrex_workspaces(user_id, workspace_name)
  values (new.id, 'My BerreX Desk')
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

revoke all on function public.berrex_handle_new_user() from public, anon, authenticated;

drop trigger if exists berrex_on_auth_user_created on auth.users;
create trigger berrex_on_auth_user_created
  after insert on auth.users
  for each row execute function public.berrex_handle_new_user();
