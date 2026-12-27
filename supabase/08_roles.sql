-- Level 2, step 2: board roles, checked by the database on every request.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.
--
-- owner:  boards.user_id. Can do everything.
-- editor: can change lists, cards, labels and checklists.
-- viewer: can only look.

begin;

-- Everyone on a board except its owner.
create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

create index board_members_user_id_idx on public.board_members (user_id);

-- Helpers for the rules below. The app can't call anything in this schema.
create schema private;
grant usage on schema private to authenticated;

-- The boards the logged-in user can see or, if can_edit is true, change.
create function private.board_ids(can_edit boolean)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.boards where user_id = (select auth.uid())
  union
  select board_id from public.board_members
  where user_id = (select auth.uid()) and (role = 'editor' or not can_edit)
$$;

create function private.list_ids(can_edit boolean)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.lists where board_id in (select private.board_ids(can_edit))
$$;

create function private.card_ids(can_edit boolean)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.cards where list_id in (select private.list_ids(can_edit))
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Members: everyone on a board can see who else is on it. Nobody can change this table directly.
alter table public.board_members enable row level security;
revoke all on public.board_members from anon, authenticated;
grant select on public.board_members to authenticated;

create policy "Members can see who is on their boards"
  on public.board_members for select to authenticated
  using (board_id in (select private.board_ids(false)));

-- Boards: members can see them. Renaming and deleting stay with the owner.
drop policy "Users can see their own boards" on public.boards;
create policy "Members can see their boards"
  on public.boards for select to authenticated
  using ((select auth.uid()) = user_id or id in (select private.board_ids(false)));

-- Lists
drop policy "Users can see their own lists" on public.lists;
drop policy "Users can add lists to their own boards" on public.lists;
drop policy "Users can change their own lists" on public.lists;
drop policy "Users can delete their own lists" on public.lists;

create policy "Members can see lists" on public.lists for select to authenticated
  using (board_id in (select private.board_ids(false)));
create policy "Editors can add lists" on public.lists for insert to authenticated
  with check (board_id in (select private.board_ids(true)));
create policy "Editors can change lists" on public.lists for update to authenticated
  using (board_id in (select private.board_ids(true)))
  with check (board_id in (select private.board_ids(true)));
create policy "Editors can delete lists" on public.lists for delete to authenticated
  using (board_id in (select private.board_ids(true)));

-- Cards
drop policy "Users can see their own cards" on public.cards;
drop policy "Users can add cards to their own lists" on public.cards;
drop policy "Users can change their own cards" on public.cards;
drop policy "Users can delete their own cards" on public.cards;

create policy "Members can see cards" on public.cards for select to authenticated
  using (list_id in (select private.list_ids(false)));
create policy "Editors can add cards" on public.cards for insert to authenticated
  with check (list_id in (select private.list_ids(true)));
create policy "Editors can change cards" on public.cards for update to authenticated
  using (list_id in (select private.list_ids(true)))
  with check (list_id in (select private.list_ids(true)));
create policy "Editors can delete cards" on public.cards for delete to authenticated
  using (list_id in (select private.list_ids(true)));

-- A card stays on its board, even for someone who can edit two boards.
create function private.keep_card_on_board()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select board_id from public.lists where id = new.list_id)
    is distinct from (select board_id from public.lists where id = old.list_id)
  then
    raise exception 'Cards can only move within their own board.' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
revoke execute on function private.keep_card_on_board() from public, anon;

create trigger keep_card_on_board
  before update of list_id on public.cards
  for each row when (new.list_id is distinct from old.list_id)
  execute function private.keep_card_on_board();

-- Labels
drop policy "Users can see their own labels" on public.labels;
drop policy "Users can add labels to their own boards" on public.labels;
drop policy "Users can delete their own labels" on public.labels;

create policy "Members can see labels" on public.labels for select to authenticated
  using (board_id in (select private.board_ids(false)));
create policy "Editors can add labels" on public.labels for insert to authenticated
  with check (board_id in (select private.board_ids(true)));
create policy "Editors can delete labels" on public.labels for delete to authenticated
  using (board_id in (select private.board_ids(true)));

-- Labels on cards. The card and the label must be on the same board.
drop policy "Users can see labels on their own cards" on public.card_labels;
drop policy "Users can put their own labels on their own cards" on public.card_labels;
drop policy "Users can take labels off their own cards" on public.card_labels;

create policy "Members can see labels on cards" on public.card_labels for select to authenticated
  using (card_id in (select private.card_ids(false)));
create policy "Editors can put labels on cards" on public.card_labels for insert to authenticated
  with check (
    card_id in (select private.card_ids(true))
    and exists (
      select 1
      from public.cards
      join public.lists on lists.id = cards.list_id
      join public.labels on labels.board_id = lists.board_id
      where cards.id = card_id and labels.id = label_id
    )
  );
create policy "Editors can take labels off cards" on public.card_labels for delete to authenticated
  using (card_id in (select private.card_ids(true)));

-- Checklists
drop policy "Users can see their own checklist items" on public.checklist_items;
drop policy "Users can add checklist items to their own cards" on public.checklist_items;
drop policy "Users can tick their own checklist items" on public.checklist_items;
drop policy "Users can delete their own checklist items" on public.checklist_items;

create policy "Members can see checklist items" on public.checklist_items for select to authenticated
  using (card_id in (select private.card_ids(false)));
create policy "Editors can add checklist items" on public.checklist_items for insert to authenticated
  with check (card_id in (select private.card_ids(true)));
create policy "Editors can tick checklist items" on public.checklist_items for update to authenticated
  using (card_id in (select private.card_ids(true)))
  with check (card_id in (select private.card_ids(true)));
create policy "Editors can delete checklist items" on public.checklist_items for delete to authenticated
  using (card_id in (select private.card_ids(true)));

commit;
