-- Level 2, step 1: deleting a user's account no longer deletes what they made on other people's boards.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.
-- Deleting the owner's account still deletes their own boards and everything on them.

begin;

alter table public.lists
  alter column user_id drop not null,
  drop constraint lists_user_id_fkey,
  add constraint lists_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete set null;

alter table public.cards
  alter column user_id drop not null,
  drop constraint cards_user_id_fkey,
  add constraint cards_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete set null;

alter table public.labels
  alter column user_id drop not null,
  drop constraint labels_user_id_fkey,
  add constraint labels_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete set null;

alter table public.card_labels
  alter column user_id drop not null,
  drop constraint card_labels_user_id_fkey,
  add constraint card_labels_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete set null;

alter table public.checklist_items
  alter column user_id drop not null,
  drop constraint checklist_items_user_id_fkey,
  add constraint checklist_items_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete set null;

commit;
