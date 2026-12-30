begin;

create or replace function public.admin_list_videos(
  p_status text default 'all',
  p_search text default null,
  p_category text default null,
  p_subject text default null,
  p_sort text default 'updated_desc',
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  term text;
  result jsonb;
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_status not in ('all', 'draft', 'published', 'archived')
    or p_sort not in ('updated_desc', 'updated_asc', 'title_asc', 'title_desc', 'sort_order_asc')
    or p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
    or (p_category is not null and char_length(p_category) > 100)
    or (p_subject is not null and char_length(p_subject) > 140)
  then
    raise exception using errcode = '22023', message = 'Video filters are invalid';
  end if;

  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select v.*
    from public.videos v
    where (p_status = 'all' or v.status = p_status)
      and (nullif(pg_catalog.btrim(p_category), '') is null or v.category = p_category)
      and (nullif(pg_catalog.btrim(p_subject), '') is null or v.subject = p_subject)
      and (
        term is null
        or pg_catalog.strpos(pg_catalog.lower(v.title), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.description), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.course), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.subject), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.unit), pg_catalog.lower(term)) > 0
      )
  ),
  matched_rn as (
    select
      m.*,
      row_number() over (
        order by
          case when p_sort = 'updated_desc' then m.updated_at end desc,
          case when p_sort = 'updated_asc' then m.updated_at end asc,
          case when p_sort = 'title_asc' then m.title end asc,
          case when p_sort = 'title_desc' then m.title end desc,
          case when p_sort = 'sort_order_asc' then m.sort_order end asc,
          m.created_at desc,
          m.id desc
      ) as rn
    from matched m
  ),
  totals as (select count(*)::bigint as n from matched),
  state as (
    select n, least(p_page, greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)) as pg
    from totals
  ),
  rows as (
    select mr.*
    from matched_rn mr
    cross join state s
    where mr.rn > (s.pg - 1) * p_page_size
      and mr.rn <= s.pg * p_page_size
  )
  select jsonb_build_object(
    'total', s.n,
    'page', s.pg,
    'page_size', p_page_size,
    'stats', jsonb_build_object(
      'total', (select count(*) from public.videos),
      'published', (select count(*) from public.videos where status = 'published'),
      'drafts', (select count(*) from public.videos where status = 'draft'),
      'archived', (select count(*) from public.videos where status = 'archived'),
      'total_size_bytes', (select coalesce(sum(file_size), 0)::bigint from public.videos)
    ),
    'categories', coalesce((select jsonb_agg(x.category order by x.category) from (select distinct category from public.videos) x), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(x.subject order by x.subject) from (select distinct subject from public.videos) x), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'title', x.title,
          'description', x.description,
          'category', x.category,
          'course', x.course,
          'subject', x.subject,
          'unit', x.unit,
          'r2_key', x.r2_key,
          'thumbnail_r2_key', x.thumbnail_r2_key,
          'duration_seconds', x.duration_seconds,
          'file_size', x.file_size,
          'mime_type', x.mime_type,
          'status', x.status,
          'upload_status', x.upload_status,
          'sort_order', x.sort_order,
          'created_by', x.created_by,
          'updated_by', x.updated_by,
          'created_at', x.created_at,
          'updated_at', x.updated_at
        )
        order by x.rn
      )
      from rows x
    ), '[]'::jsonb)
  )
  into result
  from state s;

  return result;
end;
$$;

create or replace function public.student_list_published_videos(
  p_category text default null,
  p_subject text default null,
  p_search text default null,
  p_page integer default 1,
  p_page_size integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid;
  term text;
  has_entitlement boolean;
  result jsonb;
begin
  actor := (select auth.uid());
  if not exists (
    select 1
    from public.profiles p
    where p.id = actor
      and p.role in ('student', 'admin')
  ) then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 100
    or (p_search is not null and char_length(p_search) > 100)
    or (p_category is not null and char_length(p_category) > 100)
    or (p_subject is not null and char_length(p_subject) > 140)
  then
    raise exception using errcode = '22023', message = 'Video filters are invalid';
  end if;

  select exists (
    select 1
    from public.student_entitlements e
    where e.profile_id = actor
      and e.scope = 'whole_platform'
  ) into has_entitlement;

  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      v.id,
      v.title,
      v.description,
      v.category,
      v.course,
      v.subject,
      v.unit,
      v.thumbnail_r2_key,
      v.duration_seconds,
      v.file_size,
      v.mime_type,
      v.sort_order,
      v.created_at
    from public.videos v
    where v.status = 'published'
      and v.upload_status = 'ready'
      and v.r2_key is not null
      and (nullif(pg_catalog.btrim(p_category), '') is null or v.category = p_category)
      and (nullif(pg_catalog.btrim(p_subject), '') is null or v.subject = p_subject)
      and (
        term is null
        or pg_catalog.strpos(pg_catalog.lower(v.title), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.description), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.course), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.subject), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(v.unit), pg_catalog.lower(term)) > 0
      )
  ),
  matched_rn as (
    select
      m.*,
      row_number() over (order by m.sort_order asc, m.created_at desc, m.id desc) as rn
    from matched m
  ),
  totals as (select count(*)::bigint as n from matched),
  state as (
    select n, least(p_page, greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)) as pg
    from totals
  ),
  rows as (
    select mr.*
    from matched_rn mr
    cross join state s
    where mr.rn > (s.pg - 1) * p_page_size
      and mr.rn <= s.pg * p_page_size
  )
  select jsonb_build_object(
    'total', s.n,
    'page', s.pg,
    'page_size', p_page_size,
    'has_entitlement', has_entitlement,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'title', x.title,
          'description', x.description,
          'category', x.category,
          'course', x.course,
          'subject', x.subject,
          'unit', x.unit,
          'has_thumbnail', x.thumbnail_r2_key is not null,
          'duration_seconds', x.duration_seconds,
          'file_size', x.file_size,
          'mime_type', x.mime_type,
          'sort_order', x.sort_order,
          'created_at', x.created_at
        )
        order by x.rn
      )
      from rows x
    ), '[]'::jsonb)
  )
  into result
  from state s;

  return result;
end;
$$;

revoke all on function public.admin_list_videos(text, text, text, text, text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_videos(text, text, text, text, text, integer, integer)
  to authenticated;

revoke all on function public.student_list_published_videos(text, text, text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.student_list_published_videos(text, text, text, integer, integer)
  to authenticated;

commit;
