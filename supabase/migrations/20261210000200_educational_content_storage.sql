begin;

create table public.educational_content (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 180),
  description text not null default '' check (char_length(description)<=2000),
  subject text not null check (char_length(btrim(subject)) between 2 and 140),
  module text not null default '' check (char_length(module)<=180),
  content_type text not null check (content_type in ('module_pdf','notes','study_material','other')),
  university_id uuid references public.universities(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  current_file_id uuid,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index educational_content_scope_status_idx on public.educational_content(status,university_id,created_at desc);
create index educational_content_subject_idx on public.educational_content(lower(subject));
create trigger educational_content_touch_updated_at before update on public.educational_content
  for each row execute function public.set_updated_at();

create table public.educational_file_blobs (
  sha256 text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation')),
  file_size bigint not null check (file_size between 1 and 26214400),
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create table public.educational_files (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.educational_content(id) on delete restrict,
  sha256 text not null references public.educational_file_blobs(sha256) on delete restrict,
  original_filename text not null check (char_length(original_filename) between 1 and 180),
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(content_id,sha256)
);
create index educational_files_content_created_idx on public.educational_files(content_id,created_at desc);
alter table public.educational_content add constraint educational_content_current_file_fkey
  foreign key(current_file_id) references public.educational_files(id) on delete restrict;

alter table public.educational_content enable row level security;
alter table public.educational_file_blobs enable row level security;
alter table public.educational_files enable row level security;
revoke all on public.educational_content,public.educational_file_blobs,public.educational_files
  from public,anon,authenticated,service_role;
grant select on public.educational_content,public.educational_files to authenticated;
create policy "Students see published content in their university scope" on public.educational_content
  for select to authenticated using (
    status='published' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student'
      and (educational_content.university_id is null or educational_content.university_id=p.university_id))
    and exists(select 1 from public.student_entitlements e where e.profile_id=(select auth.uid()) and e.scope='whole_platform')
  );
create policy "Students see current files for published content in scope" on public.educational_files
  for select to authenticated using (exists(select 1 from public.educational_content c
    join public.profiles p on p.id=(select auth.uid())
    where c.id=educational_files.content_id
      and c.current_file_id=educational_files.id
      and c.status='published' and p.role='student'
      and (c.university_id is null or c.university_id=p.university_id))
    and exists(select 1 from public.student_entitlements e where e.profile_id=(select auth.uid()) and e.scope='whole_platform'));

create or replace function public.can_student_read_educational_storage_object(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.educational_file_blobs as blob
    join public.educational_files as file_record on file_record.sha256 = blob.sha256
    join public.educational_content as content on content.current_file_id = file_record.id
    join public.profiles as student on student.id = (select auth.uid())
    where blob.storage_path = p_storage_path
      and student.role = 'student'
      and content.status = 'published'
      and (content.university_id is null or content.university_id = student.university_id)
      and exists (
        select 1
        from public.student_entitlements as entitlement
        where entitlement.profile_id = student.id
          and entitlement.scope = 'whole_platform'
      )
  );
$$;
revoke all on function public.can_student_read_educational_storage_object(text)
  from public, anon, authenticated, service_role;
grant execute on function public.can_student_read_educational_storage_object(text)
  to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('educational-materials','educational-materials',false,26214400,array['application/pdf','image/jpeg','image/png','image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy "Admins upload educational materials" on storage.objects for insert to authenticated with check (
  bucket_id='educational-materials' and exists(select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.role='admin'));
create policy "Admins read educational materials" on storage.objects for select to authenticated using (
  bucket_id='educational-materials' and exists(select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.role='admin'));
create policy "Students read published educational materials in scope" on storage.objects for select to authenticated using (
  bucket_id='educational-materials'
  and public.can_student_read_educational_storage_object(name));
create policy "Admins remove only unreferenced education uploads" on storage.objects for delete to authenticated using (
  bucket_id='educational-materials' and exists(select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.role='admin')
  and not exists(select 1 from public.educational_file_blobs b where b.storage_path=name));

create or replace function public.admin_list_content(
  p_status text default 'all',p_search text default null,p_university_id uuid default null,p_page integer default 1,p_page_size integer default 25
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text; result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_status not in ('all','draft','published','archived') or p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 50 or (p_search is not null and char_length(p_search)>100) then
    raise exception using errcode='22023',message='Content filters are invalid';
  end if;
  term:=nullif(btrim(p_search),'');
  with matched as (
    select c.*,u.name university,f.id file_id,f.original_filename,b.mime_type,b.file_size
    from public.educational_content c left join public.universities u on u.id=c.university_id
      left join public.educational_files f on f.id=c.current_file_id
      left join public.educational_file_blobs b on b.sha256=f.sha256
    where (p_status='all' or c.status=p_status) and (p_university_id is null or c.university_id=p_university_id)
      and (term is null or strpos(lower(c.title),lower(term))>0 or strpos(lower(c.subject),lower(term))>0
        or strpos(lower(c.module),lower(term))>0)
  ), totals as (select count(*)::bigint total from matched),
  page_state as (select total,least(p_page,greatest(ceil(total::numeric/p_page_size)::integer,1)) current_page from totals),
  page_rows as (select m.* from matched m cross join page_state order by updated_at desc,id desc
    offset ((page_state.current_page-1)*p_page_size) limit p_page_size)
  select jsonb_build_object('total',page_state.total,'page',page_state.current_page,'page_size',p_page_size,
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'description',x.description,'subject',x.subject,'module',x.module,
      'content_type',x.content_type,'status',x.status,'university_id',x.university_id,
      'university',coalesce(x.university,'Shared'),'updated_at',x.updated_at,'file_id',x.file_id,
      'file_name',x.original_filename,'mime_type',x.mime_type,'file_size',x.file_size)
      order by x.updated_at desc,x.id desc) from page_rows x),'[]'::jsonb)) into result from page_state;
  return result;
end;
$$;
revoke all on function public.admin_list_content(text,text,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_content(text,text,uuid,integer,integer) to authenticated;

create or replace function public.admin_get_content(p_content_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  select jsonb_build_object('id',c.id,'title',c.title,'description',c.description,'subject',c.subject,'module',c.module,
    'content_type',c.content_type,'status',c.status,'university_id',c.university_id,'university',coalesce(u.name,'Shared'),
    'updated_at',c.updated_at,'file',case when f.id is null then null else jsonb_build_object('id',f.id,
      'file_name',f.original_filename,'mime_type',b.mime_type,'file_size',b.file_size,'sha256',b.sha256) end)
  into result from public.educational_content c left join public.universities u on u.id=c.university_id
    left join public.educational_files f on f.id=c.current_file_id left join public.educational_file_blobs b on b.sha256=f.sha256
    where c.id=p_content_id;
  return result;
end;
$$;
revoke all on function public.admin_get_content(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_get_content(uuid) to authenticated;

create or replace function public.admin_save_content(
  p_content_id uuid,p_title text,p_description text,p_subject text,p_module text,p_content_type text,p_university_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid; content_id uuid; before_data jsonb;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 2 and 180 or p_description is null
    or char_length(p_description)>2000 or p_subject is null or char_length(btrim(p_subject)) not between 2 and 140
    or p_module is null or char_length(p_module)>180 or p_content_type not in ('module_pdf','notes','study_material','other') then
    raise exception using errcode='22023',message='Content metadata is invalid';
  end if;
  if p_university_id is not null and not exists(select 1 from public.universities u where u.id=p_university_id) then
    raise exception using errcode='22023',message='University does not exist';
  end if;
  if p_content_id is null then
    insert into public.educational_content(title,description,subject,module,content_type,university_id,created_by,updated_by)
      values(btrim(p_title),btrim(p_description),btrim(p_subject),btrim(p_module),p_content_type,p_university_id,actor,actor)
      returning id into content_id;
    insert into public.admin_audit_logs(actor_id,action,target_type,target_id,after_context)
      values(actor,'content.created','educational_content',content_id::text,
        jsonb_build_object('title',btrim(p_title),'subject',btrim(p_subject),'status','draft'));
  else
    select jsonb_build_object('title',c.title,'description',c.description,'subject',c.subject,'module',c.module,
      'content_type',c.content_type,'university_id',c.university_id,'status',c.status)
      into before_data from public.educational_content c where c.id=p_content_id for update;
    if not found then raise exception using errcode='P0002',message='Content not found'; end if;
    update public.educational_content set title=btrim(p_title),description=btrim(p_description),subject=btrim(p_subject),
      module=btrim(p_module),content_type=p_content_type,university_id=p_university_id,updated_by=actor
      where id=p_content_id returning id into content_id;
    insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context)
      values(actor,'content.updated','educational_content',content_id::text,before_data,
        jsonb_build_object('title',btrim(p_title),'description',btrim(p_description),'subject',btrim(p_subject),
          'module',btrim(p_module),'content_type',p_content_type,'university_id',p_university_id));
  end if;
  return content_id;
end;
$$;
revoke all on function public.admin_save_content(uuid,text,text,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_save_content(uuid,text,text,text,text,text,uuid) to authenticated;

create or replace function public.admin_set_content_state(p_content_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; old_status text; content_title text;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_status not in ('draft','published','archived') then
    raise exception using errcode='22023',message='Content state is invalid';
  end if;
  select status,title into old_status,content_title from public.educational_content where id=p_content_id for update;
  if not found then raise exception using errcode='P0002',message='Content not found'; end if;
  if p_status='published' and not exists(select 1 from public.educational_content c where c.id=p_content_id and c.current_file_id is not null) then
    raise exception using errcode='55000',message='Attach an educational file before publishing';
  end if;
  update public.educational_content set status=p_status,updated_by=actor where id=p_content_id;
  insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context)
    values(actor,'content.'||p_status,'educational_content',p_content_id::text,
      jsonb_build_object('status',old_status),jsonb_build_object('status',p_status,'title',content_title));
  return jsonb_build_object('id',p_content_id,'status',p_status);
end;
$$;
revoke all on function public.admin_set_content_state(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_set_content_state(uuid,text) to authenticated;

create or replace function public.admin_find_file_blob(p_sha256 text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='File digest is invalid'; end if;
  select jsonb_build_object('storage_path',storage_path,'mime_type',mime_type,'file_size',file_size)
    into result from public.educational_file_blobs where sha256=p_sha256;
  return result;
end;
$$;
revoke all on function public.admin_find_file_blob(text) from public,anon,authenticated,service_role;
grant execute on function public.admin_find_file_blob(text) to authenticated;

create or replace function public.admin_attach_content_file(
  p_content_id uuid,p_storage_path text,p_file_name text,p_mime_type text,p_file_size bigint,p_sha256 text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; file_id uuid; canonical_path text; reused boolean:=false; old_file uuid;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_content_id is null or p_storage_path is null or char_length(p_storage_path)>255
    or p_file_name is null or char_length(p_file_name) not between 1 and 180
    or p_mime_type not in ('application/pdf','image/jpeg','image/png','image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation')
    or p_file_size is null or p_file_size not between 1 and 26214400 or p_sha256 is null
    or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='File metadata is invalid'; end if;
  if not exists(select 1 from public.educational_content c where c.id=p_content_id) then
    raise exception using errcode='P0002',message='Content not found'; end if;
  select storage_path into canonical_path from public.educational_file_blobs where sha256=p_sha256;
  if found then
    reused:=true;
    if not exists(select 1 from storage.objects where bucket_id='educational-materials' and name=canonical_path) then
      raise exception using errcode='55000',message='A matching stored object is unavailable'; end if;
  else
    if split_part(p_storage_path,'/',1)<>actor::text or not exists(select 1 from storage.objects o
      where o.bucket_id='educational-materials' and o.name=p_storage_path and o.owner_id=actor::text) then
      raise exception using errcode='42501',message='Educational upload is not authorized'; end if;
    insert into public.educational_file_blobs(sha256,storage_path,mime_type,file_size,uploaded_by)
      values(p_sha256,p_storage_path,p_mime_type,p_file_size,actor) on conflict(sha256) do nothing;
    select storage_path into canonical_path from public.educational_file_blobs where sha256=p_sha256;
    reused:=canonical_path<>p_storage_path;
  end if;
  if exists(select 1 from public.educational_file_blobs b where b.sha256=p_sha256
    and (b.mime_type<>p_mime_type or b.file_size<>p_file_size)) then
    raise exception using errcode='22023',message='File digest metadata does not match'; end if;
  insert into public.educational_files(content_id,sha256,original_filename,uploaded_by)
    values(p_content_id,p_sha256,p_file_name,actor) on conflict(content_id,sha256)
    do update set original_filename=excluded.original_filename returning id into file_id;
  select current_file_id into old_file from public.educational_content where id=p_content_id for update;
  update public.educational_content set current_file_id=file_id,updated_by=actor where id=p_content_id;
  insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context)
    values(actor,'content.file_replaced','educational_content',p_content_id::text,jsonb_build_object('file_id',old_file),
      jsonb_build_object('file_id',file_id,'file_name',p_file_name,'mime_type',p_mime_type,'file_size',p_file_size,'sha256',p_sha256));
  return jsonb_build_object('file_id',file_id,'storage_path',canonical_path,'reused',reused);
end;
$$;
revoke all on function public.admin_attach_content_file(uuid,text,text,text,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_attach_content_file(uuid,text,text,text,bigint,text) to authenticated;

create or replace function public.student_list_published_content(p_search text default null,p_page integer default 1,p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; uni uuid; term text; result jsonb;
begin
  actor:=(select auth.uid());
  select university_id into uni from public.profiles where id=actor and role='student';
  if not found then raise exception using errcode='42501',message='Student access required'; end if;
  if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search)>100) then raise exception using errcode='22023',message='Content filters are invalid'; end if;
  term:=nullif(btrim(p_search),'');
  with matched as (
    select c.id,c.title,c.description,c.subject,c.module,c.content_type,u.name university,
      f.id file_id,f.original_filename,b.mime_type,b.file_size,c.created_at
    from public.educational_content c left join public.universities u on u.id=c.university_id
      left join public.educational_files f on f.id=c.current_file_id
      left join public.educational_file_blobs b on b.sha256=f.sha256
    where c.status='published' and (c.university_id is null or c.university_id=uni)
      and exists(select 1 from public.student_entitlements e where e.profile_id=actor and e.scope='whole_platform')
      and (term is null or strpos(lower(c.title),lower(term))>0 or strpos(lower(c.subject),lower(term))>0
        or strpos(lower(c.module),lower(term))>0)
  ), totals as (select count(*)::bigint total from matched),
  page_state as (select total,least(p_page,greatest(ceil(total::numeric/p_page_size)::integer,1)) current_page from totals),
  page_rows as (select m.* from matched m cross join page_state order by created_at desc,id desc
    offset ((page_state.current_page-1)*p_page_size) limit p_page_size)
  select jsonb_build_object('total',page_state.total,'page',page_state.current_page,'page_size',p_page_size,
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'description',x.description,
      'subject',x.subject,'module',x.module,'content_type',x.content_type,'university',coalesce(x.university,'Shared'),
      'file_id',x.file_id,'file_name',x.original_filename,'mime_type',x.mime_type,'file_size',x.file_size,
      'created_at',x.created_at) order by x.created_at desc,x.id desc) from page_rows x),'[]'::jsonb)) into result from page_state;
  return result;
end;
$$;
revoke all on function public.student_list_published_content(text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.student_list_published_content(text,integer,integer) to authenticated;

create or replace function public.student_content_file_path(p_file_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; file_path text;
begin
  actor:=(select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required'; end if;
  select b.storage_path into file_path from public.educational_files f
    join public.educational_file_blobs b on b.sha256=f.sha256
    join public.educational_content c on c.id=f.content_id
    join public.profiles p on p.id=actor
    where f.id=p_file_id and c.current_file_id=f.id and c.status='published'
      and (c.university_id is null or c.university_id=p.university_id)
      and exists(select 1 from public.student_entitlements e where e.profile_id=actor and e.scope='whole_platform');
  return file_path;
end;
$$;
revoke all on function public.student_content_file_path(uuid) from public,anon,authenticated,service_role;
grant execute on function public.student_content_file_path(uuid) to authenticated;

create or replace function public.admin_content_file_path(p_file_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare file_path text;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required'; end if;
  select b.storage_path into file_path from public.educational_files f
    join public.educational_file_blobs b on b.sha256=f.sha256 where f.id=p_file_id;
  return file_path;
end;
$$;
revoke all on function public.admin_content_file_path(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_content_file_path(uuid) to authenticated;

commit;
