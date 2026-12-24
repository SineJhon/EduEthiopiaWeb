-- Add alphabetical sorting (name_asc, name_desc) to admin_list_payment_requests_filtered.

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
    or p_sort not in ('date_desc', 'date_asc', 'amount_desc', 'amount_asc', 'name_asc', 'name_desc')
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
          case when p_sort = 'name_asc' then pg_catalog.lower(m.full_name) end asc,
          case when p_sort = 'name_desc' then pg_catalog.lower(m.full_name) end desc,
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
          case when p_sort = 'name_asc' then pg_catalog.lower(x.full_name) end asc,
          case when p_sort = 'name_desc' then pg_catalog.lower(x.full_name) end desc,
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
