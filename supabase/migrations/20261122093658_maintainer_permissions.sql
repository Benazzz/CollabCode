alter policy requests_read on public.join_requests using (profile_id = (select auth.uid()) or exists (select 1 from public.project_members m where m.project_id = join_requests.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer')));
alter policy requests_update on public.join_requests using (exists (select 1 from public.project_members m where m.project_id = join_requests.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer'))) with check (exists (select 1 from public.project_members m where m.project_id = join_requests.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer')));
alter policy tasks_delete on public.tasks using (exists (
 select 1 from public.project_members m where m.project_id = tasks.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer')
));
create or replace function private.review_join_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.project_members where project_id = old.project_id and profile_id = auth.uid() and role in ('owner','maintainer')) then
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
