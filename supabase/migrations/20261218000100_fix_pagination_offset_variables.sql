-- Fix OFFSET variable issue in pagination RPCs
-- PostgreSQL does not allow parameter expressions in OFFSET with prepared statements
-- (which Supabase uses). Replacing OFFSET with ROW_NUMBER-based pagination.

begin;

-- 1. Fix admin_list_audit_logs (migration 6)
create or replace function public.admin_list_audit_logs(
  p_search text default null,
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
  actor uuid;
  term text;
  result jsonb;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id = actor and p.role = 'admin') then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100) then
    raise exception using errcode = '22023', message = 'Audit search is invalid';
  end if;
  term := nullif(btrim(p_search), '');

  with matched as (
    select a.id, a.actor_id, p.full_name actor_name, p.email actor_email, a.action, a.target_type, a.target_id,
      a.occurred_at, a.before_context, a.after_context
    from public.admin_audit_logs a
    left join public.profiles p on p.id = a.actor_id
    where term is null
      or strpos(lower(a.action), lower(term)) > 0
      or strpos(lower(a.target_type), lower(term)) > 0
      or strpos(lower(a.target_id), lower(term)) > 0
      or strpos(lower(coalesce(p.full_name, '')), lower(term)) > 0
      or strpos(lower(coalesce(p.email, '')), lower(term)) > 0
  ),
  matched_rn as (
    select m.*, row_number() over (order by occurred_at desc, id desc) as rn
    from matched m
  ),
  totals as (select count(*)::bigint total from matched),
  page_state as (
    select total,
           least(p_page, greatest(ceil(total::numeric / p_page_size)::integer, 1)) as current_page
    from totals
  ),
  page_rows as (
    select mr.*
    from matched_rn mr
    cross join page_state ps
    where mr.rn > (ps.current_page - 1) * p_page_size
      and mr.rn <= ps.current_page * p_page_size
  )
  select jsonb_build_object(
    'total', page_state.total,
    'page', page_state.current_page,
    'page_size', p_page_size,
    'events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'actor_id', x.actor_id,
          'actor_name', x.actor_name,
          'actor_email', x.actor_email,
          'action', x.action,
          'target_type', x.target_type,
          'target_id', x.target_id,
          'occurred_at', x.occurred_at,
          'before_context', x.before_context,
          'after_context', x.after_context
        )
        order by x.occurred_at desc, x.id desc
      )
      from page_rows x
    ), '[]'::jsonb)
  )
  into result
  from page_state;
  return result;
end;
$$;

revoke all on function public.admin_list_audit_logs(text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_list_audit_logs(text, integer, integer) to authenticated;

-- 2. Fix admin_list_students_filtered (migration 7/11)
create or replace function public.admin_list_students_filtered(
  p_page integer default 1,
  p_page_size integer default 25,
  p_search text default null,
  p_university_id uuid default null,
  p_from date default null,
  p_to date default null,
  p_access text default 'all',
  p_payment text default 'all'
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

  if p_page not between 1 and 10000
    or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
    or p_access not in ('all', 'with_access', 'without_access')
    or p_payment not in ('all', 'pending', 'approved', 'rejected', 'needs_info', 'none')
    or (p_from is not null and p_to is not null and p_from > p_to)
  then
    raise exception using errcode = '22023', message = 'Student filters are invalid';
  end if;

  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      p.id,
      p.full_name,
      p.email,
      p.created_at,
      u.name university,
      exists (
        select 1
        from public.student_entitlements e
        where e.profile_id = p.id
          and e.scope = 'whole_platform'
      ) has_access,
      coalesce(
        (
          select r.status
          from public.payment_requests r
          where r.profile_id = p.id
          order by r.created_at desc
          limit 1
        ),
        'none'
      ) payment_status
    from public.profiles p
    join public.universities u on u.id = p.university_id
    where p.role = 'student'
      and (p_university_id is null or p.university_id = p_university_id)
      and (p_from is null or p.created_at >= p_from::timestamptz)
      and (p_to is null or p.created_at < (p_to + 1)::timestamptz)
      and (
        term is null
        or pg_catalog.strpos(pg_catalog.lower(p.full_name), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(p.email), pg_catalog.lower(term)) > 0
      )
  ),
  filtered as (
    select *
    from matched m
    where (
      p_access = 'all'
      or (p_access = 'with_access' and m.has_access)
      or (p_access = 'without_access' and not m.has_access)
    )
    and (p_payment = 'all' or m.payment_status = p_payment)
  ),
  filtered_rn as (
    select f.*, row_number() over (order by f.created_at desc, f.id) as rn
    from filtered f
  ),
  totals as (
    select count(*)::bigint n
    from filtered
  ),
  page_state as (
    select
      n,
      least(
        p_page,
        greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)
      ) pg
    from totals
  ),
  page_rows as (
    select fr.*
    from filtered_rn fr
    cross join page_state s
    where fr.rn > (s.pg - 1) * p_page_size
      and fr.rn <= s.pg * p_page_size
  )
  select pg_catalog.jsonb_build_object(
    'total_count', s.n,
    'page', s.pg,
    'page_size', p_page_size,
    'items',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'full_name', r.full_name,
          'email', r.email,
          'university_name', r.university,
          'created_at', r.created_at,
          'has_access', r.has_access,
          'payment_status', r.payment_status
        )
        order by r.created_at desc, r.id
      )
      from page_rows r
    ), '[]'::jsonb)
  )
  into result
  from page_state s;

  return result;
end;
$$;

revoke all on function public.admin_list_students_filtered(integer, integer, text, uuid, date, date, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_students_filtered(integer, integer, text, uuid, date, date, text, text)
  to authenticated;

-- 3. Fix admin_list_universities (migration 9)
create or replace function public.admin_list_universities(
  p_page integer default 1,
  p_page_size integer default 25,
  p_search text default null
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

  if p_page not between 1 and 10000
    or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
  then
    raise exception using errcode = '22023', message = 'University filters are invalid';
  end if;

  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      u.id,
      u.name,
      u.active,
      u.created_at,
      count(p.id)::bigint student_count
    from public.universities u
    left join public.profiles p
      on p.university_id = u.id
      and p.role = 'student'
    where term is null
      or pg_catalog.strpos(pg_catalog.lower(u.name), pg_catalog.lower(term)) > 0
    group by u.id
  ),
  matched_rn as (
    select m.*, row_number() over (order by m.name) as rn
    from matched m
  ),
  totals as (
    select count(*)::bigint n
    from matched
  ),
  state as (
    select
      n,
      least(
        p_page,
        greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)
      ) pg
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
    'items',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'name', r.name,
          'active', r.active,
          'created_at', r.created_at,
          'student_count', r.student_count
        )
        order by r.name
      )
      from rows r
    ), '[]'::jsonb)
  )
  into result
  from state s;

  return result;
end;
$$;

revoke all on function public.admin_list_universities(integer, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_universities(integer, integer, text)
  to authenticated;

-- 4. Fix admin_list_payment_requests_filtered (migration 11)
create or replace function public.admin_list_payment_requests_filtered(
  p_status text default null,
  p_method text default null,
  p_search text default null,
  p_from date default null,
  p_to date default null,
  p_sort text default 'date_desc',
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
  if not exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
    or (p_status is not null and p_status not in ('pending', 'approved', 'rejected', 'needs_info'))
    or (p_method is not null and p_method not in ('CBE', 'Telebirr'))
    or p_sort not in ('date_desc', 'date_asc', 'amount_desc', 'amount_asc')
    or (p_search is not null and char_length(p_search) > 100)
    or (p_from is not null and p_to is not null and p_from > p_to)
  then
    raise exception using errcode = '22023', message = 'Payment filters are invalid';
  end if;
  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select r.id, r.method, r.reference, r.amount, r.currency, r.status, r.created_at, r.updated_at,
      p.id student_id, p.full_name, p.email, u.name university
    from public.payment_requests r
    join public.profiles p on p.id = r.profile_id
    join public.universities u on u.id = p.university_id
    where (p_status is null or r.status = p_status)
      and (p_method is null or r.method = p_method)
      and (p_from is null or r.created_at >= p_from::timestamptz)
      and (p_to is null or r.created_at < (p_to + 1)::timestamptz)
      and (term is null
        or pg_catalog.strpos(pg_catalog.lower(p.full_name), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(p.email), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(r.reference), pg_catalog.lower(term)) > 0)
  ),
  matched_rn as (
    select m.*,
      row_number() over (
        order by
          case when p_sort = 'date_desc' then m.created_at end desc,
          case when p_sort = 'date_asc' then m.created_at end asc,
          case when p_sort = 'amount_desc' then m.amount end desc,
          case when p_sort = 'amount_asc' then m.amount end asc,
          m.id desc
      ) as rn
    from matched m
  ),
  totals as (select count(*)::bigint n from matched),
  state as (
    select n,
           least(p_page, greatest(ceil(n::numeric / p_page_size)::integer, 1)) as pg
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
    'requests', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'method', x.method,
          'reference', x.reference,
          'amount', x.amount,
          'currency', x.currency,
          'status', x.status,
          'created_at', x.created_at,
          'updated_at', x.updated_at,
          'student_id', x.student_id,
          'student_name', x.full_name,
          'student_email', x.email,
          'university', x.university
        )
        order by
          case when p_sort = 'date_desc' then x.created_at end desc,
          case when p_sort = 'date_asc' then x.created_at end asc,
          case when p_sort = 'amount_desc' then x.amount end desc,
          case when p_sort = 'amount_asc' then x.amount end asc,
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

revoke all on function public.admin_list_payment_requests_filtered(
  text, text, text, date, date, text, integer, integer
) from public, anon, authenticated, service_role;
grant execute on function public.admin_list_payment_requests_filtered(
  text, text, text, date, date, text, integer, integer
) to authenticated;

-- 5. Fix admin_list_entitlements (migration 11)
create or replace function public.admin_list_entitlements(
  p_search text default null,
  p_access text default 'all',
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
  if not exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  if p_access not in ('all', 'with_access', 'without_access')
    or p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
  then
    raise exception using errcode = '22023', message = 'Access search is invalid';
  end if;
  term := nullif(btrim(p_search), '');

  with matched as (
    select p.id, p.full_name, p.email, u.name university,
      e.granted_at, e.source_payment_request_id,
      r.amount payment_amount, r.currency payment_currency, r.status payment_status,
      exists(
        select 1 from public.admin_audit_logs a
        where a.target_type = 'student' and a.target_id = p.id::text and a.action = 'entitlement.revoked'
      ) revoked
    from public.profiles p
    join public.universities u on u.id = p.university_id
    left join public.student_entitlements e on e.profile_id = p.id and e.scope = 'whole_platform'
    left join lateral (
      select pr.*
      from public.payment_requests pr
      where pr.id = e.source_payment_request_id
         or (e.id is null and pr.profile_id = p.id and pr.status = 'approved')
      order by (pr.id = e.source_payment_request_id) desc, pr.created_at desc
      limit 1
    ) r on true
    where p.role = 'student'
      and (p_access = 'all'
        or (p_access = 'with_access' and e.id is not null)
        or (p_access = 'without_access' and e.id is null))
      and (term is null
        or pg_catalog.strpos(pg_catalog.lower(p.full_name), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(p.email), pg_catalog.lower(term)) > 0)
  ),
  matched_rn as (
    select m.*, row_number() over (order by m.full_name, m.id) as rn
    from matched m
  ),
  totals as (select count(*)::bigint n from matched),
  state as (
    select n,
           least(p_page, greatest(ceil(n::numeric / p_page_size)::integer, 1)) as pg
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
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'full_name', x.full_name,
          'email', x.email,
          'university', x.university,
          'has_permanent_access', x.granted_at is not null,
          'granted_at', x.granted_at,
          'source_payment_request_id', x.source_payment_request_id,
          'payment_amount', x.payment_amount,
          'payment_currency', x.payment_currency,
          'payment_status', x.payment_status,
          'revoked', x.revoked,
          'revocation_history', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'reason', a.after_context->>'reason',
                'occurred_at', a.occurred_at,
                'administrator', actor.email
              )
              order by a.occurred_at desc
            )
            from public.admin_audit_logs a
            left join public.profiles actor on actor.id = a.actor_id
            where a.target_type = 'student'
              and a.target_id = x.id::text
              and a.action = 'entitlement.revoked'
          ), '[]'::jsonb)
        )
        order by x.full_name, x.id
      )
      from rows x
    ), '[]'::jsonb)
  )
  into result
  from state s;

  return result;
end;
$$;

revoke all on function public.admin_list_entitlements(text, text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_entitlements(text, text, integer, integer)
  to authenticated;

-- 6. Fix admin_list_content_management (migration 13)
create or replace function public.admin_list_content_management(
  p_status text default 'all',
  p_search text default null,
  p_university_id uuid default null,
  p_subject text default null,
  p_content_type text default 'all',
  p_access text default 'all',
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
  if not exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  if p_status not in ('all', 'draft', 'published', 'archived')
    or p_content_type not in ('all', 'module_pdf', 'notes', 'study_material', 'other')
    or p_access not in ('all', 'free', 'premium')
    or p_sort not in ('updated_desc', 'updated_asc', 'title_asc', 'title_desc')
    or p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
    or (p_subject is not null and char_length(p_subject) > 140)
  then
    raise exception using errcode = '22023', message = 'Content filters are invalid';
  end if;
  term := nullif(btrim(p_search), '');

  with matched as (
    select c.id, c.title, c.description, c.subject, c.module, c.content_type, c.status,
      c.is_free_preview, c.university_id, u.name university, c.updated_at, c.created_at,
      f.id file_id, f.original_filename, b.mime_type, b.file_size
    from public.educational_content c
    left join public.universities u on u.id = c.university_id
    left join public.educational_files f on f.id = c.current_file_id
    left join public.educational_file_blobs b on b.sha256 = f.sha256
    where (p_status = 'all' or c.status = p_status)
      and (p_university_id is null or c.university_id = p_university_id)
      and (p_subject is null or c.subject = p_subject)
      and (p_content_type = 'all' or c.content_type = p_content_type)
      and (p_access = 'all'
        or (p_access = 'free' and c.is_free_preview)
        or (p_access = 'premium' and not c.is_free_preview))
      and (term is null
        or pg_catalog.strpos(pg_catalog.lower(c.title), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(c.subject), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(c.module), pg_catalog.lower(term)) > 0)
  ),
  matched_rn as (
    select m.*,
      row_number() over (
        order by
          case when p_sort = 'updated_desc' then m.updated_at end desc,
          case when p_sort = 'updated_asc' then m.updated_at end asc,
          case when p_sort = 'title_asc' then m.title end asc,
          case when p_sort = 'title_desc' then m.title end desc,
          m.id
      ) as rn
    from matched m
  ),
  totals as (select count(*)::bigint n from matched),
  state as (
    select n,
           least(p_page, greatest(ceil(n::numeric / p_page_size)::integer, 1)) as pg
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
      'total', (select count(*) from public.educational_content),
      'published', (select count(*) from public.educational_content where status = 'published'),
      'drafts', (select count(*) from public.educational_content where status = 'draft'),
      'archived', (select count(*) from public.educational_content where status = 'archived'),
      'free_preview', (select count(*) from public.educational_content where is_free_preview),
      'premium', (select count(*) from public.educational_content where not is_free_preview),
      'by_type', coalesce((
        select jsonb_agg(
          jsonb_build_object('content_type', x.content_type, 'count', x.n)
          order by x.content_type
        )
        from (select content_type, count(*)::bigint n from public.educational_content group by content_type) x
      ), '[]'::jsonb)
    ),
    'subjects', coalesce((
      select jsonb_agg(x.subject order by x.subject)
      from (select distinct subject from public.educational_content) x
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'title', x.title,
          'description', x.description,
          'subject', x.subject,
          'module', x.module,
          'content_type', x.content_type,
          'status', x.status,
          'is_free_preview', x.is_free_preview,
          'university_id', x.university_id,
          'university', coalesce(x.university, 'Shared'),
          'updated_at', x.updated_at,
          'created_at', x.created_at,
          'file_id', x.file_id,
          'file_name', x.original_filename,
          'mime_type', x.mime_type,
          'file_size', x.file_size
        )
        order by
          case when p_sort = 'updated_desc' then x.updated_at end desc,
          case when p_sort = 'updated_asc' then x.updated_at end asc,
          case when p_sort = 'title_asc' then x.title end asc,
          case when p_sort = 'title_desc' then x.title end desc,
          x.id
      )
      from rows x
    ), '[]'::jsonb)
  )
  into result
  from state s;

  return result;
end;
$$;

revoke all on function public.admin_list_content_management(
  text, text, uuid, text, text, text, text, integer, integer
) from public, anon, authenticated, service_role;
grant execute on function public.admin_list_content_management(
  text, text, uuid, text, text, text, text, integer, integer
) to authenticated;

-- 7. Fix student_list_published_content (migration 13)
create or replace function public.student_list_published_content(
  p_search text default null,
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
  actor uuid;
  uni uuid;
  term text;
  has_access boolean;
  result jsonb;
begin
  actor := (select auth.uid());
  select university_id into uni from public.profiles where id = actor and role = 'student';
  if not found then
    raise exception using errcode = '42501', message = 'Student access required';
  end if;
  if p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
  then
    raise exception using errcode = '22023', message = 'Content filters are invalid';
  end if;
  select exists(select 1 from public.student_entitlements e
    where e.profile_id = actor and e.scope = 'whole_platform') into has_access;
  term := nullif(btrim(p_search), '');

  with matched as (
    select c.id, c.title, c.description, c.subject, c.module, c.content_type, c.is_free_preview,
      u.name university, f.id file_id, f.original_filename, b.mime_type, b.file_size, c.created_at
    from public.educational_content c
    left join public.universities u on u.id = c.university_id
    left join public.educational_files f on f.id = c.current_file_id
    left join public.educational_file_blobs b on b.sha256 = f.sha256
    where c.status = 'published'
      and (c.university_id is null or c.university_id = uni)
      and (c.is_free_preview or has_access)
      and (term is null
        or pg_catalog.strpos(pg_catalog.lower(c.title), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(c.subject), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(c.module), pg_catalog.lower(term)) > 0)
  ),
  matched_rn as (
    select m.*, row_number() over (order by m.created_at desc, m.id) as rn
    from matched m
  ),
  totals as (select count(*)::bigint n from matched),
  state as (
    select n,
           least(p_page, greatest(ceil(n::numeric / p_page_size)::integer, 1)) as pg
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
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'title', x.title,
          'description', x.description,
          'subject', x.subject,
          'module', x.module,
          'content_type', x.content_type,
          'is_free_preview', x.is_free_preview,
          'university', coalesce(x.university, 'Shared'),
          'file_id', x.file_id,
          'file_name', x.original_filename,
          'mime_type', x.mime_type,
          'file_size', x.file_size,
          'created_at', x.created_at
        )
        order by x.created_at desc, x.id
      )
      from rows x
    ), '[]'::jsonb)
  )
  into result
  from state s;

  return result;
end;
$$;

revoke all on function public.student_list_published_content(text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.student_list_published_content(text, integer, integer)
  to authenticated;

commit;
