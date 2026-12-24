-- Restrict admin_list_entitlements to paid and approved students only, and include payment/approval metadata.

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
  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      p.id,
      p.full_name,
      p.email,
      u.name university,
      e.granted_at,
      e.source_payment_request_id,
      r.amount payment_amount,
      r.currency payment_currency,
      r.status payment_status,
      r.method payment_method,
      r.reference payment_reference,
      r.created_at paid_at,
      coalesce(granter.full_name, granter.email) approved_by_name,
      granter.email approved_by_email,
      exists(
        select 1 from public.admin_audit_logs a
        where a.target_type = 'student' and a.target_id = p.id::text and a.action = 'entitlement.revoked'
      ) revoked
    from public.profiles p
    join public.universities u on u.id = p.university_id
    join public.student_entitlements e on e.profile_id = p.id and e.scope = 'whole_platform'
    join public.payment_requests r on r.id = e.source_payment_request_id and r.status = 'approved'
    left join public.profiles granter on granter.id = e.granted_by
    where p.role = 'student'
      and (term is null
        or pg_catalog.strpos(pg_catalog.lower(p.full_name), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(p.email), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(r.reference), pg_catalog.lower(term)) > 0)
  ),
  matched_rn as (
    select m.*, row_number() over (order by m.granted_at desc, m.full_name, m.id) as rn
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
          'has_permanent_access', true,
          'granted_at', x.granted_at,
          'paid_at', x.paid_at,
          'approved_by_name', x.approved_by_name,
          'approved_by_email', x.approved_by_email,
          'source_payment_request_id', x.source_payment_request_id,
          'payment_method', x.payment_method,
          'payment_reference', x.payment_reference,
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
        order by x.granted_at desc, x.full_name, x.id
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
