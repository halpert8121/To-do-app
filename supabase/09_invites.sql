-- Level 2, step 3: invite people to a board by email. No real emails are sent.
-- Run this once in the Supabase dashboard: SQL Editor > paste > Run.

begin;

create table public.board_invites (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  role text not null check (role in ('editor', 'viewer')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (board_id, email)
);

create index board_invites_email_idx on public.board_invites (email);
create index board_invites_invited_by_idx on public.board_invites (invited_by);

-- Owners can see and cancel their board's invites. Everything else goes through the functions below.
alter table public.board_invites enable row level security;
revoke all on public.board_invites from anon, authenticated;
grant select, delete on public.board_invites to authenticated;

create policy "Owners can see invites"
  on public.board_invites for select to authenticated
  using (board_id in (select id from public.boards where user_id = (select auth.uid())));

create policy "Owners can cancel invites"
  on public.board_invites for delete to authenticated
  using (board_id in (select id from public.boards where user_id = (select auth.uid())));

-- The logged-in user's email, but only once they have proved it is theirs.
create function private.my_email()
returns text
language sql stable security definer set search_path = ''
as $$
  select lower(email) from auth.users
  where id = (select auth.uid()) and email_confirmed_at is not null
$$;
revoke execute on function private.my_email() from public, anon, authenticated;

-- Owner: invite someone, or change the role on an invite that is still waiting.
-- It never says whether the email has an account.
create function public.invite_member(target_board uuid, invitee_email text, invitee_role text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  clean_email text := lower(trim(invitee_email));
begin
  if not exists (
    select 1 from public.boards where id = target_board and user_id = (select auth.uid())
  ) then
    raise exception 'Only the board''s owner can invite people.' using errcode = '42501';
  end if;
  if clean_email is null or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a full email address.';
  end if;
  if exists (select 1 from auth.users where id = (select auth.uid()) and lower(email) = clean_email) then
    raise exception 'You already own this board.';
  end if;
  if exists (
    select 1 from public.board_members
    join auth.users on users.id = board_members.user_id
    where board_members.board_id = target_board and lower(users.email) = clean_email
  ) then
    raise exception 'That person is already on this board.';
  end if;

  insert into public.board_invites (board_id, email, role, invited_by)
  values (target_board, clean_email, invitee_role, (select auth.uid()))
  on conflict (board_id, email) do update set role = excluded.role;
end
$$;

-- Invited person: the invites waiting for them.
create function public.my_invites()
returns table (id uuid, board_title text, role text, invited_by text)
language sql stable security definer set search_path = ''
as $$
  select board_invites.id, boards.title, board_invites.role, users.email::text
  from public.board_invites
  join public.boards on boards.id = board_invites.board_id
  join auth.users on users.id = boards.user_id
  where board_invites.email = private.my_email()
  order by board_invites.created_at
$$;

-- Invited person: accept or decline. Either way, the invite is used up.
create function public.answer_invite(invite_id uuid, accept boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  invite public.board_invites;
begin
  delete from public.board_invites
  where id = invite_id and email = private.my_email()
  returning * into invite;

  if invite.id is null then
    raise exception 'This invite is no longer available.';
  end if;
  if accept then
    insert into public.board_members (board_id, user_id, role)
    values (invite.board_id, (select auth.uid()), invite.role)
    on conflict (board_id, user_id) do nothing;
  end if;
end
$$;

revoke execute on function
  public.invite_member(uuid, text, text), public.my_invites(), public.answer_invite(uuid, boolean)
  from public, anon;
grant execute on function
  public.invite_member(uuid, text, text), public.my_invites(), public.answer_invite(uuid, boolean)
  to authenticated;

commit;
