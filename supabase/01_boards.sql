-- Step 4: boards, private to each user.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  -- Filled in by the database from the logged-in user, never by the app.
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  created_at timestamptz not null default now()
);

create index boards_user_id_idx on public.boards (user_id);

-- With this on, nobody can touch any row unless a policy below allows it.
alter table public.boards enable row level security;

-- Logged-out visitors get nothing. Logged-in users can only set the title.
revoke all on public.boards from anon, authenticated;
grant select, delete on public.boards to authenticated;
grant insert (title), update (title) on public.boards to authenticated;

create policy "Users can see their own boards"
  on public.boards for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own boards"
  on public.boards for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can rename their own boards"
  on public.boards for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own boards"
  on public.boards for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
