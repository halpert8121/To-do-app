-- Step 5: lists inside a board, private to each user.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  -- Deleting a board also deletes its lists.
  board_id uuid not null references public.boards (id) on delete cascade,
  -- Filled in by the database from the logged-in user, never by the app.
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  -- Lists are shown from the lowest position to the highest.
  position double precision not null,
  created_at timestamptz not null default now()
);

create index lists_board_id_idx on public.lists (board_id, position);
create index lists_user_id_idx on public.lists (user_id);

alter table public.lists enable row level security;

revoke all on public.lists from anon, authenticated;
grant select, delete on public.lists to authenticated;
grant insert (board_id, title, position), update (title, position) on public.lists to authenticated;

create policy "Users can see their own lists"
  on public.lists for select to authenticated
  using ((select auth.uid()) = user_id);

-- The board must belong to the user too, not just the list.
create policy "Users can add lists to their own boards"
  on public.lists for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.boards
      where boards.id = board_id and boards.user_id = (select auth.uid())
    )
  );

create policy "Users can change their own lists"
  on public.lists for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own lists"
  on public.lists for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
