begin;

create or replace function public.admin_list_audit_logs(p_search text default null,p_page integer default 1,p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; term text; result jsonb;
begin
  actor:=(select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required'; end if;
  if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search)>100) then
    raise exception using errcode='22023',message='Audit search is invalid'; end if;
  term:=nullif(btrim(p_search),'');
  with matched as (
    select a.id,a.actor_id,p.full_name actor_name,p.email actor_email,a.action,a.target_type,a.target_id,
      a.occurred_at,a.before_context,a.after_context
    from public.admin_audit_logs a left join public.profiles p on p.id=a.actor_id
    where term is null or strpos(lower(a.action),lower(term))>0 or strpos(lower(a.target_type),lower(term))>0
      or strpos(lower(a.target_id),lower(term))>0 or strpos(lower(coalesce(p.full_name,'')),lower(term))>0
      or strpos(lower(coalesce(p.email,'')),lower(term))>0
  ), totals as (select count(*)::bigint total from matched),
  page_state as (select total,least(p_page,greatest(ceil(total::numeric/p_page_size)::integer,1)) current_page from totals),
  page_rows as (select m.* from matched m cross join page_state order by occurred_at desc,id desc
    offset ((page_state.current_page-1)*p_page_size) limit p_page_size)
  select jsonb_build_object('total',page_state.total,'page',page_state.current_page,'page_size',p_page_size,
    'events',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'actor_id',x.actor_id,'actor_name',x.actor_name,
      'actor_email',x.actor_email,'action',x.action,'target_type',x.target_type,'target_id',x.target_id,
      'occurred_at',x.occurred_at,'before_context',x.before_context,'after_context',x.after_context)
      order by x.occurred_at desc,x.id desc) from page_rows x),'[]'::jsonb)) into result from page_state;
  return result;
end;
$$;
revoke all on function public.admin_list_audit_logs(text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_audit_logs(text,integer,integer) to authenticated;

create or replace function public.admin_dashboard_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid;
begin
  actor:=(select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required'; end if;
  return jsonb_build_object(
    'total_students',(select count(*) from public.profiles p where p.role='student'),
    'active_universities',(select count(*) from public.universities u where u.active),
    'pending_payment_requests',(select count(*) from public.payment_requests r where r.status='pending'),
    'approved_payments',(select count(*) from public.payment_requests r where r.status='approved'),
    'students_with_permanent_access',(select count(*) from public.student_entitlements),
    'published_educational_materials',(select count(*) from public.educational_content c where c.status='published'),
    'recent_activity',coalesce((select jsonb_agg(jsonb_build_object('actor_email',p.email,'action',a.action,
      'target_type',a.target_type,'target_id',a.target_id,'occurred_at',a.occurred_at)
      order by a.occurred_at desc,a.id desc) from
      (select * from public.admin_audit_logs order by occurred_at desc,id desc limit 8) a
      left join public.profiles p on p.id=a.actor_id),'[]'::jsonb));
end;
$$;
revoke all on function public.admin_dashboard_overview() from public,anon,authenticated,service_role;
grant execute on function public.admin_dashboard_overview() to authenticated;

commit;
