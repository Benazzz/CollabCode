create type public.invitation_status as enum ('pending','accepted','declined');
create table public.project_invitations (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 invited_by uuid not null references public.profiles(id) on delete cascade,
 message text not null default '' check (length(message) <= 1000),
 status public.invitation_status not null default 'pending',
 created_at timestamptz not null default now(), responded_at timestamptz,
 unique(project_id,profile_id)
);
create index project_invitations_profile_idx on public.project_invitations(profile_id,created_at desc);
create index project_invitations_inviter_idx on public.project_invitations(invited_by);
alter table public.project_invitations enable row level security;
revoke all on public.project_invitations from public, anon, authenticated;
grant select, delete on public.project_invitations to authenticated;
grant insert(project_id,profile_id,invited_by,message) on public.project_invitations to authenticated;
grant update(status) on public.project_invitations to authenticated;
create policy invitations_read on public.project_invitations for select to authenticated using (profile_id = (select auth.uid()) or exists (select 1 from public.project_members m where m.project_id = project_invitations.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer')));
create policy invitations_insert on public.project_invitations for insert to authenticated with check (
 invited_by = (select auth.uid()) and profile_id <> (select auth.uid()) and status = 'pending'
 and exists (select 1 from public.project_members m where m.project_id = project_invitations.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer'))
 and exists(select 1 from public.projects p where p.id = project_invitations.project_id and p.status <> 'completed')
 and not exists(select 1 from public.project_members m where m.project_id = project_invitations.project_id and m.profile_id = project_invitations.profile_id)
);
create policy invitations_update on public.project_invitations for update to authenticated using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy invitations_delete on public.project_invitations for delete to authenticated using (
 (profile_id = (select auth.uid()) and status <> 'pending')
 or (exists (select 1 from public.project_members m where m.project_id = project_invitations.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer')) and (status in ('pending','declined') or (status = 'accepted' and not exists (
 select 1 from public.project_members m where m.project_id = project_invitations.project_id and m.profile_id = project_invitations.profile_id))))
);
create function private.respond_to_invitation() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or auth.uid() <> old.profile_id then raise exception 'Only the invited person can respond'; end if;
 if old.status <> 'pending' or new.status not in ('accepted','declined') then raise exception 'This invitation has already been answered'; end if;
 if new.status = 'accepted' then
  insert into public.project_members(project_id,profile_id,role) values (old.project_id,old.profile_id,'member') on conflict (project_id,profile_id) do nothing;
  delete from public.join_requests where project_id = old.project_id and profile_id = old.profile_id and status = 'pending';
 end if;
 new.responded_at = now();
 return new;
end $$;
revoke all on function private.respond_to_invitation() from public, anon, authenticated;
create trigger respond_to_invitation before update on public.project_invitations for each row execute function private.respond_to_invitation();
create or replace function private.review_join_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.projects where id = old.project_id and owner_id = auth.uid()) then
    raise exception 'Only project managers can review requests';
  end if;
  if old.status <> 'pending' or new.status not in ('accepted','rejected') then raise exception 'This request has already been reviewed'; end if;
  if new.status = 'accepted' then
    insert into public.project_members(project_id,profile_id,role) values (old.project_id,old.profile_id,'member') on conflict (project_id,profile_id) do nothing;
    delete from public.project_invitations where project_id = old.project_id and profile_id = old.profile_id and status = 'pending';
  end if;
  new.reviewed_at = now();
  return new;
end $$;
revoke all on function private.review_join_request() from public, anon, authenticated;

alter publication supabase_realtime add table public.project_invitations;
