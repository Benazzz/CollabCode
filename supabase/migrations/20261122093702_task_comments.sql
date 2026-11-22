alter table public.tasks add constraint tasks_id_project_key unique (id,project_id);
create table public.task_comments(
 id uuid primary key default gen_random_uuid(),
 task_id uuid not null, project_id uuid not null,
 author_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check(length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(task_id,project_id) references public.tasks(id,project_id) on delete cascade
);
create index task_comments_task_idx on public.task_comments(task_id,created_at);
create index task_comments_project_idx on public.task_comments(project_id);
create index task_comments_author_idx on public.task_comments(author_id);
alter table public.task_comments enable row level security;
revoke all on public.task_comments from public, anon, authenticated;
grant select,delete on public.task_comments to authenticated;
grant insert(task_id,project_id,author_id,body) on public.task_comments to authenticated;
grant update(body) on public.task_comments to authenticated;
create policy comments_read on public.task_comments for select to authenticated using (exists(select 1 from public.project_members m where m.project_id = task_comments.project_id and m.profile_id = (select auth.uid())));
create policy comments_insert on public.task_comments for insert to authenticated with check (author_id = (select auth.uid()) and exists(select 1 from public.project_members m where m.project_id = task_comments.project_id and m.profile_id = (select auth.uid())));
create policy comments_update on public.task_comments for update to authenticated using (author_id = (select auth.uid()) and exists(select 1 from public.project_members m where m.project_id = task_comments.project_id and m.profile_id = (select auth.uid()))) with check (author_id = (select auth.uid()) and exists(select 1 from public.project_members m where m.project_id = task_comments.project_id and m.profile_id = (select auth.uid())));
create policy comments_delete on public.task_comments for delete to authenticated using (
 author_id = (select auth.uid()) or exists(select 1 from public.project_members m where m.project_id = task_comments.project_id and m.profile_id = (select auth.uid()) and m.role in ('owner','maintainer'))
);
create trigger task_comments_touch before update on public.task_comments for each row execute function private.touch_updated_at();
alter publication supabase_realtime add table public.task_comments;
