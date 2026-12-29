-- Level 2, step 5: live board updates over WebSockets (Supabase Realtime).
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.
--
-- Messages never contain any board data, only "changed". The app then loads the board again
-- through the normal permission checks.

begin;

-- Part of the board's channel address. Only members can read it, and it changes whenever someone
-- is removed, so a connection they still have open goes quiet.
alter table public.boards add column live_key uuid not null default gen_random_uuid();

-- The channels the logged-in user may listen to.
create function private.live_topics()
returns setof text
language sql stable security definer set search_path = ''
as $$
  select 'board:' || id || ':' || live_key from public.boards
  where id in (select private.board_ids(false))
$$;
revoke execute on function private.live_topics() from public, anon;
grant execute on function private.live_topics() to authenticated;

-- Supabase checks this when a WebSocket joins a private channel. There is no rule for sending,
-- so nobody can send messages from the app. Only the database can.
create policy "Members can listen to their boards"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) in (select private.live_topics())
  );

-- Tells everyone looking at a board that it changed, at most once per saved change.
create function private.announce(board uuid, live_key uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  announced text := coalesce(current_setting('app.announced', true), '');
begin
  if board is null or live_key is null or position(board::text in announced) > 0 then
    return;
  end if;
  perform set_config('app.announced', announced || ' ' || board, true);
  perform realtime.send('{}'::jsonb, 'changed', 'board:' || board || ':' || live_key, true);
exception when others then
  -- A problem with live updates must never stop someone's work from being saved.
  raise warning 'Live update not sent: %', sqlerrm;
end
$$;

create function private.announce_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  changed jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  board uuid;
begin
  if tg_table_name = 'boards' then
    perform private.announce((changed ->> 'id')::uuid, (changed ->> 'live_key')::uuid);
    return null;
  end if;

  -- When a whole list or board is deleted, its cards find no board here. That's fine, because
  -- deleting the list or board was already announced.
  if changed ? 'board_id' then
    board := (changed ->> 'board_id')::uuid;
  elsif changed ? 'list_id' then
    select lists.board_id into board from public.lists
    where lists.id = (changed ->> 'list_id')::uuid;
  else
    select lists.board_id into board
    from public.cards join public.lists on lists.id = cards.list_id
    where cards.id = (changed ->> 'card_id')::uuid;
  end if;
  perform private.announce(boards.id, boards.live_key) from public.boards where boards.id = board;

  -- Someone left or was removed: tell the old address, then move to a new one.
  if tg_table_name = 'board_members' and tg_op = 'DELETE' then
    update public.boards set live_key = gen_random_uuid() where id = board;
  end if;
  return null;
end
$$;

revoke execute on function private.announce(uuid, uuid), private.announce_change()
  from public, anon, authenticated;

create trigger announce_change after update of title or delete on public.boards
  for each row execute function private.announce_change();
create trigger announce_change after insert or update or delete on public.board_members
  for each row execute function private.announce_change();
create trigger announce_change after insert or update or delete on public.lists
  for each row execute function private.announce_change();
create trigger announce_change after insert or update or delete on public.cards
  for each row execute function private.announce_change();
create trigger announce_change after insert or update or delete on public.labels
  for each row execute function private.announce_change();
create trigger announce_change after insert or update or delete on public.card_labels
  for each row execute function private.announce_change();
create trigger announce_change after insert or update or delete on public.checklist_items
  for each row execute function private.announce_change();

commit;
