-- Step 6: cards inside a list, private to each user.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  -- Deleting a list also deletes its cards.
  list_id uuid not null references public.lists (id) on delete cascade,
  -- Filled in by the database from the logged-in user, never by the app.
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  -- Cards are shown from the lowest position to the highest.
  position double precision not null,
  created_at timestamptz not null default now()
);

create index cards_list_id_idx on public.cards (list_id, position);
create index cards_user_id_idx on public.cards (user_id);

alter table public.cards enable row level security;

-- list_id can be changed so that cards can move between lists in step 7.
revoke all on public.cards from anon, authenticated;
grant select, delete on public.cards to authenticated;
grant insert (list_id, title, position), update (list_id, title, position)
  on public.cards to authenticated;

create policy "Users can see their own cards"
  on public.cards for select to authenticated
  using ((select auth.uid()) = user_id);

-- The list must belong to the user too, not just the card.
create policy "Users can add cards to their own lists"
  on public.cards for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.lists
      where lists.id = list_id and lists.user_id = (select auth.uid())
    )
  );

create policy "Users can change their own cards"
  on public.cards for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.lists
      where lists.id = list_id and lists.user_id = (select auth.uid())
    )
  );

create policy "Users can delete their own cards"
  on public.cards for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
