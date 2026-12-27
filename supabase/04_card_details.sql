-- Step 8: a description and a due date for each card.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

alter table public.cards
  add column description text not null default '' check (char_length(description) <= 10000),
  add column due_date date;

-- The privacy rules on cards already cover the new columns.
grant update (description, due_date) on public.cards to authenticated;

commit;
