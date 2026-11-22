create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 project_id uuid not null references public.projects(id) on delete cascade,
 kind text not null check (kind in ('invitation','join_request','request_result','task_assignment','task_comment')),
 task_id uuid,
 invitation_id uuid references public.project_invitations(id) on delete cascade,
 join_request_id uuid references public.join_requests(id) on delete cascade,
 comment_id uuid references public.task_comments(id) on delete cascade,
 outcome text check (outcome in ('accepted','rejected')),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 foreign key (task_id,project_id) references public.tasks(id,project_id) on delete cascade,
 unique(recipient_id,invitation_id),
 unique(recipient_id,join_request_id,kind),
 unique(recipient_id,comment_id),
 check (
  (kind='invitation' and invitation_id is not null) or
  (kind='join_request' and join_request_id is not null) or
  (kind='request_result' and join_request_id is not null and outcome is not null) or
  (kind='task_assignment' and task_id is not null) or
  (kind='task_comment' and task_id is not null and comment_id is not null)
 )
);
create index notifications_recipient_created_idx on public.notifications(recipient_id,created_at desc,id desc);
create index notifications_unread_idx on public.notifications(recipient_id) where read_at is null;
create index notifications_actor_idx on public.notifications(actor_id);
create index notifications_project_idx on public.notifications(project_id);
create index notifications_task_project_idx on public.notifications(task_id,project_id);
create index notifications_invitation_idx on public.notifications(invitation_id);
create index notifications_request_idx on public.notifications(join_request_id);
create index notifications_comment_idx on public.notifications(comment_id);
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated;
grant select,delete on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;
create policy notifications_read on public.notifications for select to authenticated using (recipient_id=(select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated using (recipient_id=(select auth.uid())) with check (recipient_id=(select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated using (recipient_id=(select auth.uid()));

-- Trigger-only producers: clients cannot insert notifications or choose recipients.
create function private.notify_invitation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and new.status='pending' then
  insert into public.notifications(recipient_id,actor_id,project_id,kind,invitation_id)
  values(new.profile_id,new.invited_by,new.project_id,'invitation',new.id) on conflict do nothing;
 elsif tg_op='UPDATE' and new.status is distinct from old.status then
  update public.notifications set read_at=now() where invitation_id=new.id and recipient_id=new.profile_id;
 end if;
 return null;
end $$;
create trigger notify_invitation after insert or update of status on public.project_invitations for each row execute function private.notify_invitation();

create function private.notify_join_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and new.status='pending' then
  insert into public.notifications(recipient_id,actor_id,project_id,kind,join_request_id)
  select m.profile_id,new.profile_id,new.project_id,'join_request',new.id from public.project_members m
  where m.project_id=new.project_id and m.role in ('owner','maintainer') and m.profile_id<>new.profile_id
  on conflict do nothing;
 elsif tg_op='UPDATE' and new.status is distinct from old.status and new.status in ('accepted','rejected') then
  update public.notifications set read_at=now() where join_request_id=new.id and kind='join_request';
  insert into public.notifications(recipient_id,actor_id,project_id,kind,join_request_id,outcome)
  values(new.profile_id,auth.uid(),new.project_id,'request_result',new.id,new.status::text) on conflict do nothing;
 end if;
 return null;
end $$;
create trigger notify_join_request after insert or update of status on public.join_requests for each row execute function private.notify_join_request();

create function private.notify_task_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.assignee_id is not distinct from old.assignee_id then return null; end if;
  -- An old assignment alert should not imply that the task is still theirs.
  delete from public.notifications where task_id=new.id and kind='task_assignment';
 end if;
 if new.assignee_id is not null and new.assignee_id is distinct from auth.uid() then
  insert into public.notifications(recipient_id,actor_id,project_id,kind,task_id)
  values(new.assignee_id,auth.uid(),new.project_id,'task_assignment',new.id);
 end if;
 return null;
end $$;
create trigger notify_task_assignment after insert or update of assignee_id on public.tasks for each row execute function private.notify_task_assignment();

create function private.notify_task_comment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,actor_id,project_id,kind,task_id,comment_id)
 select t.assignee_id,new.author_id,new.project_id,'task_comment',new.task_id,new.id
 from public.tasks t join public.project_members m on m.project_id=t.project_id and m.profile_id=t.assignee_id
 where t.id=new.task_id and t.project_id=new.project_id and t.assignee_id<>new.author_id
 on conflict do nothing;
 return null;
end $$;
create trigger notify_task_comment after insert on public.task_comments for each row execute function private.notify_task_comment();

create function private.clean_membership_notifications() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from public.notifications where recipient_id=old.profile_id and project_id=old.project_id
   and kind in ('task_assignment','task_comment','join_request');
 elsif new.role='member' and old.role in ('owner','maintainer') then
  delete from public.notifications where recipient_id=new.profile_id and project_id=new.project_id and kind='join_request';
 end if;
 return null;
end $$;
create trigger clean_membership_notifications after delete or update of role on public.project_members for each row execute function private.clean_membership_notifications();
revoke all on function private.notify_invitation(),private.notify_join_request(),private.notify_task_assignment(),private.notify_task_comment(),private.clean_membership_notifications() from public,anon,authenticated;

-- Bring existing actionable invitations and requests into the inbox once.
insert into public.notifications(recipient_id,actor_id,project_id,kind,invitation_id,created_at)
select profile_id,invited_by,project_id,'invitation',id,created_at from public.project_invitations where status='pending' on conflict do nothing;
insert into public.notifications(recipient_id,actor_id,project_id,kind,join_request_id,created_at)
select m.profile_id,r.profile_id,r.project_id,'join_request',r.id,r.created_at
from public.join_requests r join public.project_members m on m.project_id=r.project_id
where r.status='pending' and m.role in ('owner','maintainer') and m.profile_id<>r.profile_id on conflict do nothing;
alter publication supabase_realtime add table public.notifications;
