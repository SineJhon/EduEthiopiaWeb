begin;

create or replace function public.admin_list_students(
  p_page integer default 1,
  p_page_size integer default 25,
  p_search text default null,
  p_university_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  normalized_search text;
  result jsonb;
begin
  if not exists (
    select 1
    from public.profiles as caller_profile
    where caller_profile.id = (select auth.uid())
      and caller_profile.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_page is null or p_page < 1 or p_page > 10000 then
    raise exception using errcode = '22023', message = 'Page is out of range';
  end if;
  if p_page_size is null or p_page_size < 1 or p_page_size > 50 then
    raise exception using errcode = '22023', message = 'Page size is out of range';
  end if;
  if p_search is not null and pg_catalog.char_length(p_search) > 100 then
    raise exception using errcode = '22023', message = 'Search term is too long';
  end if;

  normalized_search := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      student.id,
      student.full_name,
      student.email,
      student.university_id,
      university.name as university_name,
      student.created_at
    from public.profiles as student
    join public.universities as university on university.id = student.university_id
    where student.role = 'student'
      and (p_university_id is null or student.university_id = p_university_id)
      and (
        normalized_search is null
        or pg_catalog.strpos(pg_catalog.lower(student.full_name), pg_catalog.lower(normalized_search)) > 0
        or pg_catalog.strpos(pg_catalog.lower(student.email), pg_catalog.lower(normalized_search)) > 0
      )
  ),
  totals as (
    select pg_catalog.count(*)::bigint as total_count from matched
  ),
  page_state as (
    select
      total_count,
      least(
        p_page,
        greatest(pg_catalog.ceil(total_count::numeric / p_page_size)::integer, 1)
      ) as current_page
    from totals
  ),
  page_rows as (
    select matched.*
    from matched
    cross join page_state
    order by matched.created_at desc, matched.id desc
    offset ((page_state.current_page - 1) * p_page_size)
    limit p_page_size
  )
  select pg_catalog.jsonb_build_object(
    'total_count', page_state.total_count,
    'page', page_state.current_page,
    'page_size', p_page_size,
    'items', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', page_rows.id,
            'full_name', page_rows.full_name,
            'email', page_rows.email,
            'university_name', page_rows.university_name,
            'created_at', page_rows.created_at
          ) order by page_rows.created_at desc, page_rows.id desc
        )
        from page_rows
      ),
      '[]'::jsonb
    )
  )
  into result
  from page_state;

  return result;
end;
$function$;

create or replace function public.admin_get_student(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  result jsonb;
begin
  if not exists (
    select 1
    from public.profiles as caller_profile
    where caller_profile.id = (select auth.uid())
      and caller_profile.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_student_id is null then
    raise exception using errcode = '22023', message = 'Student ID is required';
  end if;

  select pg_catalog.jsonb_build_object(
    'id', student.id,
    'full_name', student.full_name,
    'email', student.email,
    'university_name', university.name,
    'created_at', student.created_at
  )
  into result
  from public.profiles as student
  join public.universities as university on university.id = student.university_id
  where student.id = p_student_id
    and student.role = 'student';

  return result;
end;
$function$;

revoke all on function public.admin_list_students(integer, integer, text, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.admin_get_student(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_students(integer, integer, text, uuid)
  to authenticated;
grant execute on function public.admin_get_student(uuid)
  to authenticated;

comment on function public.admin_list_students(integer, integer, text, uuid) is
  'Returns a bounded, paginated student directory to the current administrator only.';
comment on function public.admin_get_student(uuid) is
  'Returns limited directory fields for one student to the current administrator only.';

commit;
