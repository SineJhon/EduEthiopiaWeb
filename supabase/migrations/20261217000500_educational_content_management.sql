begin;

alter table public.educational_content add column is_free_preview boolean not null default false;
create index educational_content_free_published_idx on public.educational_content(status,university_id,created_at desc) where is_free_preview;

create or replace function public.admin_list_content_management(
 p_status text default 'all',p_search text default null,p_university_id uuid default null,p_subject text default null,
 p_content_type text default 'all',p_access text default 'all',p_sort text default 'updated_desc',p_page integer default 1,p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text; result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then raise exception using errcode='42501',message='Admin access required'; end if;
 if p_status not in ('all','draft','published','archived') or p_content_type not in ('all','module_pdf','notes','study_material','other')
  or p_access not in ('all','free','premium') or p_sort not in ('updated_desc','updated_asc','title_asc','title_desc')
  or p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
  or (p_search is not null and char_length(p_search)>100) or (p_subject is not null and char_length(p_subject)>140) then
  raise exception using errcode='22023',message='Content filters are invalid'; end if;
 term:=nullif(pg_catalog.btrim(p_search),'');
 with matched as(select c.id,c.title,c.description,c.subject,c.module,c.content_type,c.status,c.is_free_preview,c.university_id,u.name university,c.updated_at,c.created_at,
  f.id file_id,f.original_filename,b.mime_type,b.file_size from public.educational_content c left join public.universities u on u.id=c.university_id
  left join public.educational_files f on f.id=c.current_file_id left join public.educational_file_blobs b on b.sha256=f.sha256
  where (p_status='all' or c.status=p_status) and (p_university_id is null or c.university_id=p_university_id)
   and (p_subject is null or c.subject=p_subject) and (p_content_type='all' or c.content_type=p_content_type)
   and (p_access='all' or (p_access='free' and c.is_free_preview) or (p_access='premium' and not c.is_free_preview))
   and (term is null or pg_catalog.strpos(pg_catalog.lower(c.title),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(c.subject),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(c.module),pg_catalog.lower(term))>0)),
 totals as(select count(*)::bigint n from matched),state as(select n,least(p_page,greatest(pg_catalog.ceil(n::numeric/p_page_size)::integer,1)) pg from totals),
 rows as(select m.* from matched m cross join state s order by case when p_sort='updated_desc' then m.updated_at end desc,case when p_sort='updated_asc' then m.updated_at end asc,
  case when p_sort='title_asc' then m.title end asc,case when p_sort='title_desc' then m.title end desc,m.id offset ((s.pg-1)*p_page_size) limit p_page_size)
 select jsonb_build_object('total',s.n,'page',s.pg,'page_size',p_page_size,
  'stats',jsonb_build_object('total',(select count(*) from public.educational_content),'published',(select count(*) from public.educational_content where status='published'),
   'drafts',(select count(*) from public.educational_content where status='draft'),'archived',(select count(*) from public.educational_content where status='archived'),
   'free_preview',(select count(*) from public.educational_content where is_free_preview),'premium',(select count(*) from public.educational_content where not is_free_preview),
   'by_type',coalesce((select jsonb_agg(jsonb_build_object('content_type',x.content_type,'count',x.n) order by x.content_type) from (select content_type,count(*)::bigint n from public.educational_content group by content_type)x),'[]'::jsonb)),
  'subjects',coalesce((select jsonb_agg(x.subject order by x.subject) from (select distinct subject from public.educational_content)x),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'description',x.description,'subject',x.subject,'module',x.module,
   'content_type',x.content_type,'status',x.status,'is_free_preview',x.is_free_preview,'university_id',x.university_id,'university',coalesce(x.university,'Shared'),
   'updated_at',x.updated_at,'created_at',x.created_at,'file_id',x.file_id,'file_name',x.original_filename,'mime_type',x.mime_type,'file_size',x.file_size)
   order by case when p_sort='updated_desc' then x.updated_at end desc,case when p_sort='updated_asc' then x.updated_at end asc,case when p_sort='title_asc' then x.title end asc,case when p_sort='title_desc' then x.title end desc,x.id) from rows x),'[]'::jsonb))
 into result from state s;
 return result;
end $$;

create or replace function public.admin_set_content_access_tier(p_content_id uuid,p_is_free_preview boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; old_value boolean; content_title text;
begin
 actor:=(select auth.uid()); if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then raise exception using errcode='42501',message='Admin access required'; end if;
 if p_content_id is null or p_is_free_preview is null then raise exception using errcode='22023',message='Content access setting is invalid'; end if;
 select is_free_preview,title into old_value,content_title from public.educational_content where id=p_content_id for update;
 if not found then raise exception using errcode='P0002',message='Content not found'; end if;
 update public.educational_content set is_free_preview=p_is_free_preview,updated_by=actor where id=p_content_id;
 insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context) values(actor,'content.access_tier_changed','educational_content',p_content_id::text,
  jsonb_build_object('is_free_preview',old_value),jsonb_build_object('is_free_preview',p_is_free_preview,'title',content_title));
 return jsonb_build_object('id',p_content_id,'is_free_preview',p_is_free_preview);
end $$;

create or replace function public.student_list_published_content(p_search text default null,p_page integer default 1,p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; uni uuid; term text; has_access boolean; result jsonb;
begin
 actor:=(select auth.uid());
 select university_id into uni from public.profiles where id=actor and role='student';
 if not found then raise exception using errcode='42501',message='Student access required'; end if;
 if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50 or (p_search is not null and char_length(p_search)>100) then raise exception using errcode='22023',message='Content filters are invalid'; end if;
 select exists(select 1 from public.student_entitlements e where e.profile_id=actor and e.scope='whole_platform') into has_access;
 term:=nullif(pg_catalog.btrim(p_search),'');
 with matched as(select c.id,c.title,c.description,c.subject,c.module,c.content_type,c.is_free_preview,u.name university,f.id file_id,f.original_filename,b.mime_type,b.file_size,c.created_at
  from public.educational_content c left join public.universities u on u.id=c.university_id left join public.educational_files f on f.id=c.current_file_id left join public.educational_file_blobs b on b.sha256=f.sha256
  where c.status='published' and (c.university_id is null or c.university_id=uni) and (c.is_free_preview or has_access)
   and (term is null or pg_catalog.strpos(pg_catalog.lower(c.title),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(c.subject),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(c.module),pg_catalog.lower(term))>0)),
 totals as(select count(*)::bigint n from matched),state as(select n,least(p_page,greatest(pg_catalog.ceil(n::numeric/p_page_size)::integer,1)) pg from totals),
 rows as(select m.* from matched m cross join state s order by m.created_at desc,m.id offset ((s.pg-1)*p_page_size) limit p_page_size)
 select jsonb_build_object('total',s.n,'page',s.pg,'page_size',p_page_size,'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'description',x.description,'subject',x.subject,'module',x.module,'content_type',x.content_type,
  'is_free_preview',x.is_free_preview,'university',coalesce(x.university,'Shared'),'file_id',x.file_id,'file_name',x.original_filename,'mime_type',x.mime_type,'file_size',x.file_size,'created_at',x.created_at) order by x.created_at desc,x.id) from rows x),'[]'::jsonb)) into result from state s;
 return result;
end $$;

create or replace function public.student_content_file_path(p_file_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; file_path text;
begin
 actor:=(select auth.uid());
 if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then raise exception using errcode='42501',message='Student access required'; end if;
 select b.storage_path into file_path from public.educational_files f join public.educational_file_blobs b on b.sha256=f.sha256 join public.educational_content c on c.id=f.content_id
  join public.profiles p on p.id=actor where f.id=p_file_id and c.current_file_id=f.id and c.status='published' and (c.university_id is null or c.university_id=p.university_id)
  and (c.is_free_preview or exists(select 1 from public.student_entitlements e where e.profile_id=actor and e.scope='whole_platform'));
 return file_path;
end $$;

create or replace function public.can_student_read_educational_storage_object(p_storage_path text)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.educational_file_blobs b join public.educational_files f on f.sha256=b.sha256 join public.educational_content c on c.current_file_id=f.id
  join public.profiles p on p.id=(select auth.uid()) where b.storage_path=p_storage_path and p.role='student' and c.status='published'
  and (c.university_id is null or c.university_id=p.university_id) and (c.is_free_preview or exists(select 1 from public.student_entitlements e where e.profile_id=p.id and e.scope='whole_platform')));
$$;

revoke all on function public.admin_list_content_management(text,text,uuid,text,text,text,text,integer,integer),public.admin_set_content_access_tier(uuid,boolean),public.student_list_published_content(text,integer,integer),public.student_content_file_path(uuid),public.can_student_read_educational_storage_object(text) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_content_management(text,text,uuid,text,text,text,text,integer,integer),public.admin_set_content_access_tier(uuid,boolean) to authenticated;
grant execute on function public.student_list_published_content(text,integer,integer),public.student_content_file_path(uuid),public.can_student_read_educational_storage_object(text) to authenticated;

commit;
