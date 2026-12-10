begin;

create table public.payment_methods (
  method text primary key check (method in ('CBE', 'Telebirr')),
  account_holder text not null default '',
  account_identifier text not null default '',
  instructions text not null default '',
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
insert into public.payment_methods(method) values ('CBE'), ('Telebirr');

create table public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete restrict,
  method text not null references public.payment_methods(method),
  reference text not null default '' check (char_length(reference) <= 120),
  amount integer not null default 250 check (amount = 250),
  currency text not null default 'ETB' check (currency = 'ETB'),
  status text not null default 'pending' check (status in ('pending','approved','rejected','needs_info')),
  receipt_path text not null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, idempotency_key)
);
create index payment_requests_status_created_idx on public.payment_requests(status, created_at desc);
create index payment_requests_profile_created_idx on public.payment_requests(profile_id, created_at desc);

create table public.payment_review_history (
  id bigint generated always as identity primary key,
  payment_request_id uuid not null references public.payment_requests(id) on delete restrict,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('approved','rejected','needs_info','resubmitted')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index payment_review_history_request_idx on public.payment_review_history(payment_request_id, created_at desc);
create trigger payment_requests_touch_updated_at before update on public.payment_requests
  for each row execute function public.set_updated_at();
create trigger payment_methods_touch_updated_at before update on public.payment_methods
  for each row execute function public.set_updated_at();

create table public.student_entitlements (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete restrict,
  scope text not null default 'whole_platform' check (scope = 'whole_platform'),
  source_payment_request_id uuid unique references public.payment_requests(id) on delete restrict,
  granted_by uuid references public.profiles(id) on delete restrict,
  granted_at timestamptz not null default now(),
  expires_at timestamptz check (expires_at is null),
  unique (profile_id, scope)
);

alter table public.payment_methods enable row level security;
alter table public.payment_requests enable row level security;
alter table public.payment_review_history enable row level security;
alter table public.student_entitlements enable row level security;
revoke all on public.payment_methods, public.payment_requests, public.payment_review_history,
  public.student_entitlements from public, anon, authenticated, service_role;
grant select on public.payment_methods to anon, authenticated;
grant select on public.payment_requests, public.payment_review_history, public.student_entitlements to authenticated;
create policy "Public can read active payment methods" on public.payment_methods
  for select to anon, authenticated using (active);
create policy "Students can read their payment requests" on public.payment_requests
  for select to authenticated using (profile_id = (select auth.uid()));
create policy "Students can read their payment history" on public.payment_review_history
  for select to authenticated using (exists (select 1 from public.payment_requests r
    where r.id = payment_request_id and r.profile_id = (select auth.uid())));
create policy "Students can read their entitlements" on public.student_entitlements
  for select to authenticated using (profile_id = (select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('payment-receipts','payment-receipts',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy "Students upload own receipts" on storage.objects for insert to authenticated with check (
  bucket_id='payment-receipts' and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student'));
create policy "Students read own or admins read receipts" on storage.objects for select to authenticated using (
  bucket_id='payment-receipts' and (
    exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
    or exists(select 1 from public.payment_requests r where r.receipt_path=name and r.profile_id=(select auth.uid()))));
create policy "Students remove unreferenced own receipts" on storage.objects for delete to authenticated using (
  bucket_id='payment-receipts' and (storage.foldername(name))[1]=(select auth.uid())::text
  and not exists(select 1 from public.payment_requests r where r.receipt_path=name));

create or replace function public.payment_methods_for_students()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('method',method,'account_holder',account_holder,
    'account_identifier',account_identifier,'instructions',instructions) order by method),'[]'::jsonb)
  from public.payment_methods where active;
$$;
revoke all on function public.payment_methods_for_students() from public,anon,authenticated,service_role;
grant execute on function public.payment_methods_for_students() to anon,authenticated;

create or replace function public.admin_payment_methods()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('method',method,'account_holder',account_holder,
    'account_identifier',account_identifier,'instructions',instructions,'active',active,'updated_at',updated_at)
    order by method),'[]'::jsonb) into result from public.payment_methods;
  return result;
end;
$$;
revoke all on function public.admin_payment_methods() from public,anon,authenticated,service_role;
grant execute on function public.admin_payment_methods() to authenticated;

create or replace function public.admin_update_payment_method(
  p_method text,p_account_holder text,p_account_identifier text,p_instructions text,p_active boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; old_active boolean;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_method not in ('CBE','Telebirr') or p_account_holder is null or p_account_identifier is null
    or p_instructions is null or char_length(p_account_holder)>120 or char_length(p_account_identifier)>120
    or char_length(p_instructions)>1000 then
    raise exception using errcode='22023',message='Payment configuration is invalid';
  end if;
  if p_active and (length(btrim(p_account_holder))=0 or length(btrim(p_account_identifier))=0
    or length(btrim(p_instructions))=0) then
    raise exception using errcode='22023',message='Complete the account details before activation';
  end if;
  select active into old_active from public.payment_methods where method=p_method for update;
  if not found then raise exception using errcode='P0002',message='Payment method not found'; end if;
  update public.payment_methods set account_holder=btrim(p_account_holder),account_identifier=btrim(p_account_identifier),
    instructions=btrim(p_instructions),active=p_active,updated_by=actor where method=p_method;
  insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context)
    values(actor,'payment_configuration.updated','payment_method',p_method,
      jsonb_build_object('active',old_active),jsonb_build_object('active',p_active,'account_details_updated',true));
  return jsonb_build_object('method',p_method,'active',p_active);
end;
$$;
revoke all on function public.admin_update_payment_method(text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.admin_update_payment_method(text,text,text,text,boolean) to authenticated;

create or replace function public.student_submit_payment(p_method text,p_reference text,p_receipt_path text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; request_id uuid; existing public.payment_requests%rowtype;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required';
  end if;
  if p_method not in ('CBE','Telebirr') or p_reference is null or char_length(p_reference)>120
    or p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 100
    or p_receipt_path is null or split_part(p_receipt_path,'/',1)<>actor::text then
    raise exception using errcode='22023',message='Payment request details are invalid';
  end if;
  if not exists(select 1 from public.payment_methods m where m.method=p_method and m.active) then
    raise exception using errcode='22023',message='This payment method is unavailable';
  end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='payment-receipts'
    and o.name=p_receipt_path and o.owner_id=actor::text) then
    raise exception using errcode='42501',message='Receipt upload is not authorized';
  end if;
  insert into public.payment_requests(profile_id,method,reference,amount,currency,receipt_path,idempotency_key)
    values(actor,p_method,btrim(p_reference),250,'ETB',p_receipt_path,p_idempotency_key)
    on conflict(profile_id,idempotency_key) do nothing returning id into request_id;
  if request_id is null then
    select * into existing from public.payment_requests r where r.profile_id=actor and r.idempotency_key=p_idempotency_key;
    return jsonb_build_object('id',existing.id,'status',existing.status,'amount',existing.amount,'currency',existing.currency,'created',false);
  end if;
  return jsonb_build_object('id',request_id,'status','pending','amount',250,'currency','ETB','created',true);
end;
$$;
revoke all on function public.student_submit_payment(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.student_submit_payment(text,text,text,text) to authenticated;

create or replace function public.student_resubmit_payment(p_request_id uuid,p_reference text,p_receipt_path text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; old_request public.payment_requests%rowtype;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required';
  end if;
  if p_request_id is null or p_receipt_path is null or split_part(p_receipt_path,'/',1)<>actor::text
    or p_reference is null or char_length(p_reference)>120 then
    raise exception using errcode='22023',message='Payment update is invalid';
  end if;
  select * into old_request from public.payment_requests r where r.id=p_request_id and r.profile_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Payment request not found'; end if;
  if old_request.status<>'needs_info' then
    raise exception using errcode='55000',message='Only requests needing more information can be resubmitted';
  end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='payment-receipts' and o.name=p_receipt_path and o.owner_id=actor::text) then
    raise exception using errcode='42501',message='Receipt upload is not authorized';
  end if;
  update public.payment_requests set receipt_path=p_receipt_path,reference=btrim(p_reference),status='pending' where id=p_request_id;
  insert into public.payment_review_history(payment_request_id,actor_id,action,note)
    values(p_request_id,actor,'resubmitted','Student submitted additional payment information');
  return jsonb_build_object('id',p_request_id,'status','pending');
end;
$$;
revoke all on function public.student_resubmit_payment(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.student_resubmit_payment(uuid,text,text) to authenticated;

create or replace function public.student_list_payment_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; result jsonb;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required';
  end if;
  select coalesce(jsonb_agg(item order by (item->>'created_at') desc),'[]'::jsonb) into result
  from (select jsonb_build_object('id',r.id,'method',r.method,'reference',r.reference,'amount',r.amount,
    'currency',r.currency,'status',r.status,'created_at',r.created_at,'updated_at',r.updated_at,
    'plan','Whole-platform access',
    'reason',(select h.note from public.payment_review_history h where h.payment_request_id=r.id
      and h.action in ('rejected','needs_info') order by h.created_at desc,h.id desc limit 1),
    'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'reason',h.note,'created_at',h.created_at)
      order by h.created_at desc,h.id desc) from public.payment_review_history h where h.payment_request_id=r.id),'[]'::jsonb)
  ) item from public.payment_requests r where r.profile_id=actor) requests;
  return jsonb_build_object('requests',coalesce(result,'[]'::jsonb));
end;
$$;
revoke all on function public.student_list_payment_requests() from public,anon,authenticated,service_role;
grant execute on function public.student_list_payment_requests() to authenticated;

create or replace function public.admin_list_payment_requests(
  p_status text default null,p_search text default null,p_page integer default 1,p_page_size integer default 25
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text; result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
    or (p_status is not null and p_status not in ('pending','approved','rejected','needs_info'))
    or (p_search is not null and char_length(p_search)>100) then
    raise exception using errcode='22023',message='Payment search is invalid';
  end if;
  term := nullif(btrim(p_search),'');
  with matched as (
    select r.id,r.method,r.reference,r.amount,r.currency,r.status,r.created_at,r.updated_at,
      p.id student_id,p.full_name,p.email,u.name university
    from public.payment_requests r join public.profiles p on p.id=r.profile_id
      join public.universities u on u.id=p.university_id
    where (p_status is null or r.status=p_status) and (term is null
      or strpos(lower(p.full_name),lower(term))>0 or strpos(lower(p.email),lower(term))>0
      or strpos(lower(r.reference),lower(term))>0)
  ), totals as (select count(*)::bigint total from matched),
  page_state as (select total,least(p_page,greatest(ceil(total::numeric/p_page_size)::integer,1)) current_page from totals),
  page_rows as (select m.* from matched m cross join page_state order by created_at desc,id desc
    offset ((page_state.current_page-1)*p_page_size) limit p_page_size)
  select jsonb_build_object('total',page_state.total,'page',page_state.current_page,'limit',p_page_size,
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'method',x.method,'reference',x.reference,
      'amount',x.amount,'currency',x.currency,'status',x.status,'created_at',x.created_at,'updated_at',x.updated_at,
      'student_id',x.student_id,'student_name',x.full_name,'student_email',x.email,'university',x.university)
      order by x.created_at desc,x.id desc) from page_rows x),'[]'::jsonb)) into result from page_state;
  return result;
end;
$$;
revoke all on function public.admin_list_payment_requests(text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_payment_requests(text,text,integer,integer) to authenticated;

create or replace function public.admin_get_payment_request(p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  select jsonb_build_object('id',r.id,'method',r.method,'reference',r.reference,'amount',r.amount,'currency',r.currency,
    'status',r.status,'receipt_path',r.receipt_path,'created_at',r.created_at,'updated_at',r.updated_at,
    'student',jsonb_build_object('id',p.id,'full_name',p.full_name,'email',p.email,'university',u.name),
    'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'reason',h.note,
      'created_at',h.created_at,'actor_email',a.email) order by h.created_at desc,h.id desc)
      from public.payment_review_history h join public.profiles a on a.id=h.actor_id where h.payment_request_id=r.id),'[]'::jsonb))
    into result from public.payment_requests r join public.profiles p on p.id=r.profile_id
      join public.universities u on u.id=p.university_id where r.id=p_request_id;
  return result;
end;
$$;
revoke all on function public.admin_get_payment_request(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_get_payment_request(uuid) to authenticated;

create or replace function public.admin_review_payment(p_request_id uuid,p_action text,p_reason text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; payment public.payment_requests%rowtype; next_status text; entitlement_id uuid; existed boolean:=false;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_action not in ('approve','reject','needs_info') or p_request_id is null or p_reason is null
    or char_length(btrim(p_reason))>500 or (p_action<>'approve' and char_length(btrim(p_reason))<3) then
    raise exception using errcode='22023',message='A valid decision and reason are required';
  end if;
  select * into payment from public.payment_requests r where r.id=p_request_id for update;
  if not found then raise exception using errcode='P0002',message='Payment request not found'; end if;
  if payment.status not in ('pending','needs_info') then
    raise exception using errcode='55000',message='This request has already been reviewed';
  end if;
  next_status := case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'needs_info' end;
  if p_action='approve' then
    select id into entitlement_id from public.student_entitlements where profile_id=payment.profile_id and scope='whole_platform';
    existed := found;
    if not existed then
      insert into public.student_entitlements(profile_id,scope,source_payment_request_id,granted_by)
        values(payment.profile_id,'whole_platform',payment.id,actor)
        on conflict(profile_id,scope) do nothing returning id into entitlement_id;
      if entitlement_id is null then existed:=true; end if;
    end if;
  end if;
  update public.payment_requests set status=next_status where id=payment.id;
  insert into public.payment_review_history(payment_request_id,actor_id,action,note)
    values(payment.id,actor,next_status,btrim(p_reason));
  insert into public.admin_audit_logs(actor_id,action,target_type,target_id,before_context,after_context)
    values(actor,'payment.'||next_status,'payment_request',payment.id::text,
      jsonb_build_object('status',payment.status),jsonb_build_object('status',next_status,
        'permanent_access_granted',(p_action='approve' and not existed)));
  return jsonb_build_object('id',payment.id,'status',next_status,'permanent_access_granted',(p_action='approve' and not existed));
end;
$$;
revoke all on function public.admin_review_payment(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_review_payment(uuid,text,text) to authenticated;

create or replace function public.student_access_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; rows jsonb;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'status','active','starts_at',e.granted_at,
    'expires_at',null,'slug','all-platform','name','Whole-platform access','department','*','subject','*',
    'content_type','*','source_payment_request_id',e.source_payment_request_id) order by e.granted_at desc),'[]'::jsonb)
    into rows from public.student_entitlements e where e.profile_id=actor;
  return jsonb_build_object('has_permanent_access',jsonb_array_length(rows)>0,'entitlements',rows);
end;
$$;
revoke all on function public.student_access_overview() from public,anon,authenticated,service_role;
grant execute on function public.student_access_overview() to authenticated;

create or replace function public.student_check_content_access(p_department text,p_subject text,p_content_type text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid; allowed boolean; reason text;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required';
  end if;
  select exists(select 1 from public.student_entitlements e where e.profile_id=actor) into allowed;
  reason := case when allowed then 'active_entitlement' else 'no_active_entitlement' end;
  if not allowed and lower(btrim(coalesce(p_department,'')))='freshman'
    and lower(btrim(coalesce(p_subject,'')))='communicative english language skills'
    and lower(btrim(coalesce(p_content_type,'')))='practice' then
    allowed:=true; reason:='free_plan';
  end if;
  return jsonb_build_object('allowed',allowed,'reason',reason,
    'entitlement',case when reason='free_plan' then jsonb_build_object('slug','free-english-practice') else null end);
end;
$$;
revoke all on function public.student_check_content_access(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.student_check_content_access(text,text,text) to authenticated;

create or replace function public.admin_list_entitlements(
  p_search text default null,p_access text default 'all',p_page integer default 1,p_page_size integer default 25
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text; result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  if p_access not in ('all','with_access','without_access') or p_page is null or p_page not between 1 and 10000
    or p_page_size is null or p_page_size not between 1 and 50 or (p_search is not null and char_length(p_search)>100) then
    raise exception using errcode='22023',message='Access search is invalid';
  end if;
  term:=nullif(btrim(p_search),'');
  with matched as (
    select p.id,p.full_name,p.email,u.name university,e.granted_at,e.source_payment_request_id
    from public.profiles p join public.universities u on u.id=p.university_id
      left join public.student_entitlements e on e.profile_id=p.id and e.scope='whole_platform'
    where p.role='student' and (p_access='all' or (p_access='with_access' and e.id is not null)
      or (p_access='without_access' and e.id is null))
      and (term is null or strpos(lower(p.full_name),lower(term))>0 or strpos(lower(p.email),lower(term))>0)
  ), totals as (select count(*)::bigint total from matched),
  page_state as (select total,least(p_page,greatest(ceil(total::numeric/p_page_size)::integer,1)) current_page from totals),
  page_rows as (select m.* from matched m cross join page_state order by full_name,id
    offset ((page_state.current_page-1)*p_page_size) limit p_page_size)
  select jsonb_build_object('total',page_state.total,'page',page_state.current_page,'page_size',p_page_size,
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'full_name',x.full_name,'email',x.email,
      'university',x.university,'has_permanent_access',x.granted_at is not null,'granted_at',x.granted_at,
      'source_payment_request_id',x.source_payment_request_id) order by x.full_name,x.id) from page_rows x),'[]'::jsonb))
    into result from page_state;
  return result;
end;
$$;
revoke all on function public.admin_list_entitlements(text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_entitlements(text,text,integer,integer) to authenticated;

create or replace function public.admin_get_student_operations(p_student_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  select jsonb_build_object('has_permanent_access',exists(select 1 from public.student_entitlements e where e.profile_id=p.id),
    'entitlement',(select jsonb_build_object('granted_at',e.granted_at,'source_payment_request_id',e.source_payment_request_id)
      from public.student_entitlements e where e.profile_id=p.id),
    'payment_requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'amount',r.amount,
      'currency',r.currency,'method',r.method,'created_at',r.created_at) order by r.created_at desc)
      from public.payment_requests r where r.profile_id=p.id),'[]'::jsonb))
    into result from public.profiles p where p.id=p_student_id and p.role='student';
  return result;
end;
$$;
revoke all on function public.admin_get_student_operations(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_get_student_operations(uuid) to authenticated;

commit;
