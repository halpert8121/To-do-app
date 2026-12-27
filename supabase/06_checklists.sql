-- Step 10: a checklist on each card.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  -- Deleting a card also deletes its checklist.
  card_id uuid not null references public.cards (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  done boolean not null default false,
  position double precision not null,
  created_at timestamptz not null default now()
);

create index checklist_items_card_id_idx on public.checklist_items (card_id, position);
create index checklist_items_user_id_idx on public.checklist_items (user_id);

alter table public.checklist_items enable row level security;

revoke all on public.checklist_items from anon, authenticated;
grant select, delete on public.checklist_items to authenticated;
grant insert (card_id, title, position), update (done) on public.checklist_items to authenticated;

create policy "Users can see their own checklist items"
  on public.checklist_items for select to authenticated
  using ((select auth.uid()) = user_id);

-- The card must belong to the user too, not just the item.
create policy "Users can add checklist items to their own cards"
  on public.checklist_items for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.cards
      where cards.id = card_id and cards.user_id = (select auth.uid())
    )
  );

create policy "Users can tick their own checklist items"
  on public.checklist_items for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own checklist items"
  on public.checklist_items for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
