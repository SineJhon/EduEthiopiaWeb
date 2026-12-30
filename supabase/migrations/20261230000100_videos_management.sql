begin;

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 180),
  description text not null default '' check (char_length(description) <= 4000),
  category text not null check (char_length(btrim(category)) between 2 and 100),
  course text not null default '' check (char_length(course) <= 140),
  subject text not null check (char_length(btrim(subject)) between 2 and 140),
  unit text not null default '' check (char_length(unit) <= 140),
  r2_key text unique check (r2_key is null or char_length(btrim(r2_key)) between 5 and 512),
  thumbnail_r2_key text check (thumbnail_r2_key is null or char_length(btrim(thumbnail_r2_key)) between 5 and 512),
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 86400),
  file_size bigint not null default 0 check (file_size >= 0),
  mime_type text not null default 'video/mp4' check (
    mime_type in ('video/mp4', 'video/webm', 'video/quicktime', 'application/x-mpegURL')
  ),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  upload_status text not null default 'pending' check (upload_status in ('pending', 'ready', 'failed')),
  sort_order integer not null default 0,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint videos_published_requires_ready_file check (
    status <> 'published'
    or (r2_key is not null and upload_status = 'ready' and file_size > 0)
  )
);

create index if not exists videos_published_catalog_idx
  on public.videos (category, subject, sort_order, created_at desc)
  where status = 'published' and upload_status = 'ready';

create index if not exists videos_admin_updated_idx
  on public.videos (status, updated_at desc, id desc);

create index if not exists videos_category_subject_unit_idx
  on public.videos (lower(category), lower(subject), lower(unit));

create index if not exists videos_created_by_idx
  on public.videos (created_by);

drop trigger if exists videos_touch_updated_at on public.videos;
create trigger videos_touch_updated_at
  before update on public.videos
  for each row execute function public.set_updated_at();

alter table public.videos enable row level security;

revoke all on public.videos from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.videos to authenticated, service_role;

drop policy if exists "Admins can read all videos" on public.videos;
create policy "Admins can read all videos"
  on public.videos
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

drop policy if exists "Admins can insert videos" on public.videos;
create policy "Admins can insert videos"
  on public.videos
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

drop policy if exists "Admins can update videos" on public.videos;
create policy "Admins can update videos"
  on public.videos
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

drop policy if exists "Admins can delete videos" on public.videos;
create policy "Admins can delete videos"
  on public.videos
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

drop policy if exists "Students can read published videos" on public.videos;
create policy "Students can read published videos"
  on public.videos
  for select
  to authenticated
  using (
    status = 'published'
    and upload_status = 'ready'
    and r2_key is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'student'
    )
  );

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
  totals as (select count(*)::bigint as n from matched),
  state as (
    select n, least(p_page, greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)) as pg
    from totals
  ),
  rows as (
    select m.*
    from matched m
    cross join state s
    order by
      case when p_sort = 'updated_desc' then m.updated_at end desc,
      case when p_sort = 'updated_asc' then m.updated_at end asc,
      case when p_sort = 'title_asc' then m.title end asc,
      case when p_sort = 'title_desc' then m.title end desc,
      case when p_sort = 'sort_order_asc' then m.sort_order end asc,
      m.created_at desc,
      m.id desc
    offset ((s.pg - 1) * p_page_size)
    limit p_page_size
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
        order by
          case when p_sort = 'updated_desc' then x.updated_at end desc,
          case when p_sort = 'updated_asc' then x.updated_at end asc,
          case when p_sort = 'title_asc' then x.title end asc,
          case when p_sort = 'title_desc' then x.title end desc,
          case when p_sort = 'sort_order_asc' then x.sort_order end asc,
          x.created_at desc,
          x.id desc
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
  totals as (select count(*)::bigint as n from matched),
  state as (
    select n, least(p_page, greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)) as pg
    from totals
  ),
  rows as (
    select m.*
    from matched m
    cross join state s
    order by m.sort_order asc, m.created_at desc, m.id desc
    offset ((s.pg - 1) * p_page_size)
    limit p_page_size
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
        order by x.sort_order asc, x.created_at desc, x.id desc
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
