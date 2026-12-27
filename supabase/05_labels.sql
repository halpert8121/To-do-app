-- Step 9: colored labels. Each board has its own, and a card can have several.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

create table public.labels (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  color text not null check (color in ('green', 'yellow', 'orange', 'red', 'purple', 'blue')),
  created_at timestamptz not null default now()
);

-- One row for each label on each card.
create table public.card_labels (
  card_id uuid not null references public.cards (id) on delete cascade,
  label_id uuid not null references public.labels (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (card_id, label_id)
);

create index labels_board_id_idx on public.labels (board_id);
create index labels_user_id_idx on public.labels (user_id);
create index card_labels_label_id_idx on public.card_labels (label_id);
create index card_labels_user_id_idx on public.card_labels (user_id);

alter table public.labels enable row level security;
alter table public.card_labels enable row level security;

revoke all on public.labels, public.card_labels from anon, authenticated;
grant select, delete on public.labels, public.card_labels to authenticated;
grant insert (board_id, name, color) on public.labels to authenticated;
grant insert (card_id, label_id) on public.card_labels to authenticated;

create policy "Users can see their own labels"
  on public.labels for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add labels to their own boards"
  on public.labels for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.boards
      where boards.id = board_id and boards.user_id = (select auth.uid())
    )
  );

create policy "Users can delete their own labels"
  on public.labels for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can see labels on their own cards"
  on public.card_labels for select to authenticated
  using ((select auth.uid()) = user_id);

-- The card and the label must both be the user's, and on the same board.
create policy "Users can put their own labels on their own cards"
  on public.card_labels for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.cards
      join public.lists on lists.id = cards.list_id
      join public.labels on labels.board_id = lists.board_id
      where cards.id = card_id
        and labels.id = label_id
        and cards.user_id = (select auth.uid())
        and labels.user_id = (select auth.uid())
    )
  );

create policy "Users can take labels off their own cards"
  on public.card_labels for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
