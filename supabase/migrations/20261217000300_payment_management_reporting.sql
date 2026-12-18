begin;

create or replace function public.admin_list_payment_requests_filtered(
 p_status text default null,p_method text default null,p_search text default null,p_from date default null,p_to date default null,
 p_sort text default 'date_desc',p_page integer default 1,p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text; result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then raise exception using errcode='42501',message='Admin access required'; end if;
 if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
  or (p_status is not null and p_status not in ('pending','approved','rejected','needs_info'))
  or (p_method is not null and p_method not in ('CBE','Telebirr')) or p_sort not in ('date_desc','date_asc','amount_desc','amount_asc')
  or (p_search is not null and char_length(p_search)>100) or (p_from is not null and p_to is not null and p_from>p_to)
 then raise exception using errcode='22023',message='Payment filters are invalid'; end if;
 term:=nullif(pg_catalog.btrim(p_search),'');
 with matched as (select r.id,r.method,r.reference,r.amount,r.currency,r.status,r.created_at,r.updated_at,p.id student_id,p.full_name,p.email,u.name university
  from public.payment_requests r join public.profiles p on p.id=r.profile_id join public.universities u on u.id=p.university_id
  where (p_status is null or r.status=p_status) and (p_method is null or r.method=p_method)
   and (p_from is null or r.created_at>=p_from::timestamptz) and (p_to is null or r.created_at<(p_to+1)::timestamptz)
   and (term is null or pg_catalog.strpos(pg_catalog.lower(p.full_name),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(p.email),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(r.reference),pg_catalog.lower(term))>0)),
 totals as(select count(*)::bigint n from matched),state as(select n,least(p_page,greatest(pg_catalog.ceil(n::numeric/p_page_size)::integer,1)) pg from totals),
 rows as(select m.* from matched m cross join state s order by
  case when p_sort='date_desc' then m.created_at end desc,case when p_sort='date_asc' then m.created_at end asc,
  case when p_sort='amount_desc' then m.amount end desc,case when p_sort='amount_asc' then m.amount end asc,m.id desc
  offset ((s.pg-1)*p_page_size) limit p_page_size)
 select jsonb_build_object('total',s.n,'page',s.pg,'page_size',p_page_size,'requests',coalesce((select jsonb_agg(jsonb_build_object(
  'id',x.id,'method',x.method,'reference',x.reference,'amount',x.amount,'currency',x.currency,'status',x.status,'created_at',x.created_at,
  'updated_at',x.updated_at,'student_id',x.student_id,'student_name',x.full_name,'student_email',x.email,'university',x.university)
  order by case when p_sort='date_desc' then x.created_at end desc,case when p_sort='date_asc' then x.created_at end asc,
  case when p_sort='amount_desc' then x.amount end desc,case when p_sort='amount_asc' then x.amount end asc,x.id desc) from rows x),'[]'::jsonb)) into result from state s;
 return result;
end $$;

create or replace function public.admin_payment_dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then raise exception using errcode='42501',message='Admin access required'; end if;
 select jsonb_build_object(
  'approved_count',(select count(*) from public.payment_requests r where r.status='approved'),
  'approved_value',(select coalesce(sum(r.amount),0) from public.payment_requests r where r.status='approved' and r.currency='ETB'),
  'pending_value',(select coalesce(sum(r.amount),0) from public.payment_requests r where r.status in ('pending','needs_info') and r.currency='ETB'),
  'rejected_count',(select count(*) from public.payment_requests r where r.status='rejected'),
  'active_permanent_access',(select count(*) from public.student_entitlements e where e.scope='whole_platform'),
  'currency','ETB',
  'by_method',coalesce((select jsonb_agg(jsonb_build_object('method',m.method,'approved_count',m.approved_count,'approved_value',m.approved_value,'pending_value',m.pending_value) order by m.method)
    from (select pm.method,count(r.id) filter(where r.status='approved')::bigint approved_count,
      coalesce(sum(r.amount) filter(where r.status='approved' and r.currency='ETB'),0) approved_value,
      coalesce(sum(r.amount) filter(where r.status in ('pending','needs_info') and r.currency='ETB'),0) pending_value
      from public.payment_methods pm left join public.payment_requests r on r.method=pm.method group by pm.method) m),'[]'::jsonb),
  'recent',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'student_name',x.full_name,'student_email',x.email,'method',x.method,'amount',x.amount,'currency',x.currency,'status',x.status,'created_at',x.created_at) order by x.created_at desc)
    from (select r.id,p.full_name,p.email,r.method,r.amount,r.currency,r.status,r.created_at from public.payment_requests r join public.profiles p on p.id=r.profile_id order by r.created_at desc limit 8) x),'[]'::jsonb)) into result;
 return result;
end $$;

create or replace function public.admin_get_payment_request(p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then raise exception using errcode='42501',message='Admin access required'; end if;
 select jsonb_build_object('id',r.id,'method',r.method,'reference',r.reference,'amount',r.amount,'currency',r.currency,'status',r.status,'receipt_path',r.receipt_path,'created_at',r.created_at,'updated_at',r.updated_at,
  'student',jsonb_build_object('id',p.id,'full_name',p.full_name,'email',p.email,'university',u.name),
  'has_permanent_access',exists(select 1 from public.student_entitlements e where e.profile_id=p.id and e.scope='whole_platform'),
  'entitlement_granted_at',(select e.granted_at from public.student_entitlements e where e.profile_id=p.id and e.scope='whole_platform'),
  'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'reason',h.note,'created_at',h.created_at,'actor_email',a.email) order by h.created_at desc,h.id desc)
    from public.payment_review_history h join public.profiles a on a.id=h.actor_id where h.payment_request_id=r.id),'[]'::jsonb)) into result
 from public.payment_requests r join public.profiles p on p.id=r.profile_id join public.universities u on u.id=p.university_id where r.id=p_request_id;
 return result;
end $$;

create or replace function public.admin_list_entitlements(p_search text default null,p_access text default 'all',p_page integer default 1,p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text; result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then raise exception using errcode='42501',message='Admin access required'; end if;
 if p_access not in ('all','with_access','without_access') or p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50 or (p_search is not null and char_length(p_search)>100)
 then raise exception using errcode='22023',message='Access search is invalid'; end if;
 term:=nullif(pg_catalog.btrim(p_search),'');
 with matched as(select p.id,p.full_name,p.email,u.name university,e.granted_at,e.source_payment_request_id,r.amount payment_amount,r.currency payment_currency,r.status payment_status,
  exists(select 1 from public.admin_audit_logs a where a.target_type='student' and a.target_id=p.id::text and a.action='entitlement.revoked') revoked
  from public.profiles p join public.universities u on u.id=p.university_id left join public.student_entitlements e on e.profile_id=p.id and e.scope='whole_platform'
 left join lateral (select pr.* from public.payment_requests pr where pr.id=e.source_payment_request_id or (e.id is null and pr.profile_id=p.id and pr.status='approved') order by (pr.id=e.source_payment_request_id) desc,pr.created_at desc limit 1) r on true
 where p.role='student' and (p_access='all' or (p_access='with_access' and e.id is not null) or (p_access='without_access' and e.id is null))
  and (term is null or pg_catalog.strpos(pg_catalog.lower(p.full_name),pg_catalog.lower(term))>0 or pg_catalog.strpos(pg_catalog.lower(p.email),pg_catalog.lower(term))>0)),
 totals as(select count(*)::bigint n from matched),state as(select n,least(p_page,greatest(pg_catalog.ceil(n::numeric/p_page_size)::integer,1)) pg from totals),
 rows as(select m.* from matched m cross join state s order by m.full_name,m.id offset ((s.pg-1)*p_page_size) limit p_page_size)
 select jsonb_build_object('total',s.n,'page',s.pg,'page_size',p_page_size,'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'full_name',x.full_name,'email',x.email,'university',x.university,
 'has_permanent_access',x.granted_at is not null,'granted_at',x.granted_at,'source_payment_request_id',x.source_payment_request_id,'payment_amount',x.payment_amount,'payment_currency',x.payment_currency,'payment_status',x.payment_status,'revoked',x.revoked,
 'revocation_history',coalesce((select jsonb_agg(jsonb_build_object('reason',a.after_context->>'reason','occurred_at',a.occurred_at,'administrator',actor.email) order by a.occurred_at desc)
 from public.admin_audit_logs a left join public.profiles actor on actor.id=a.actor_id where a.target_type='student' and a.target_id=x.id::text and a.action='entitlement.revoked'),'[]'::jsonb)) order by x.full_name,x.id) from rows x),'[]'::jsonb)) into result from state s;
 return result;
end $$;

revoke all on function public.admin_list_payment_requests_filtered(text,text,text,date,date,text,integer,integer),public.admin_payment_dashboard_stats(),public.admin_list_entitlements(text,text,integer,integer),public.admin_get_payment_request(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_payment_requests_filtered(text,text,text,date,date,text,integer,integer),public.admin_payment_dashboard_stats(),public.admin_list_entitlements(text,text,integer,integer),public.admin_get_payment_request(uuid) to authenticated;
commit;
