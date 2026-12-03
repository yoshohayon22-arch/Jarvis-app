-- =====================================================================
-- Friyday — Phase 3 : sauvegarde de l'état (propositions, suivis, réglages, chat)
-- À exécuter une fois dans Supabase : SQL Editor > New query > coller > Run.
-- (Après 0001_init.sql.)
-- =====================================================================

create table if not exists public.friyday_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row Level Security : seul le propriétaire voit et modifie sa ligne.
alter table public.friyday_state enable row level security;

drop policy if exists "friyday_state_select_own" on public.friyday_state;
create policy "friyday_state_select_own" on public.friyday_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "friyday_state_insert_own" on public.friyday_state;
create policy "friyday_state_insert_own" on public.friyday_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "friyday_state_update_own" on public.friyday_state;
create policy "friyday_state_update_own" on public.friyday_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
