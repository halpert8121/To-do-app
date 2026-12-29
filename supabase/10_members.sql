-- Level 2, step 4: owners can change roles and remove people, and members can leave.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

grant update (role), delete on public.board_members to authenticated;

create policy "Owners can change roles"
  on public.board_members for update to authenticated
  using (board_id in (select id from public.boards where user_id = (select auth.uid())))
  with check (board_id in (select id from public.boards where user_id = (select auth.uid())));

create policy "Owners can remove members, and members can leave"
  on public.board_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or board_id in (select id from public.boards where user_id = (select auth.uid()))
  );

-- Everyone on a board with their email, for people who are on that board themselves.
create function public.board_people(target_board uuid)
returns table (user_id uuid, email text, role text)
language sql stable security definer set search_path = ''
as $$
  select people.user_id, users.email::text, people.role
  from (
    select boards.user_id, 'owner' as role, boards.created_at
    from public.boards where boards.id = target_board
    union all
    select board_members.user_id, board_members.role, board_members.created_at
    from public.board_members where board_members.board_id = target_board
  ) as people
  join auth.users on users.id = people.user_id
  where target_board in (select private.board_ids(false))
  order by people.role = 'owner' desc, people.created_at
$$;

revoke execute on function public.board_people(uuid) from public, anon;
grant execute on function public.board_people(uuid) to authenticated;

commit;
