begin;

create table if not exists public.entitlement_revocation_history (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  entitlement_id uuid not null,
  revoked_by uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  revoked_at timestamptz not null default now()
);
create index if not exists entitlement_revocation_history_profile_idx
  on public.entitlement_revocation_history(profile_id, revoked_at desc);
alter table public.entitlement_revocation_history enable row level security;
revoke all on public.entitlement_revocation_history from public, anon, authenticated, service_role;
grant select on public.entitlement_revocation_history to authenticated;
drop policy if exists "Admins can read entitlement revocation history" on public.entitlement_revocation_history;
create policy "Admins can read entitlement revocation history"
  on public.entitlement_revocation_history for select to authenticated
  using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

-- The recovered historical Phase 2 operation revoked approved access. Keep
-- the history table below for old records, but never expose a mutating RPC.
create or replace function public.admin_revoke_entitlement(p_student_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  raise exception using errcode='55000',message='Permanent student access cannot be revoked';
end;
$$;
revoke all on function public.admin_revoke_entitlement(uuid,text) from public,anon,authenticated,service_role;
comment on function public.admin_revoke_entitlement(uuid,text) is
  'Non-mutating compatibility stub. Approved whole-platform access is permanent; execution is revoked from application roles.';

create or replace function public.student_submit_payment(p_method text,p_reference text,p_receipt_path text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; request_id uuid; existing public.payment_requests%rowtype;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='student') then
    raise exception using errcode='42501',message='Student access required';
  end if;
  if p_method not in ('CBE','Telebirr') or p_reference is null or char_length(btrim(p_reference)) not between 1 and 120
    or p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 100
    or p_receipt_path is null or split_part(p_receipt_path,'/',1)<>actor::text then
    raise exception using errcode='22023',message='Payment request details are invalid';
  end if;
  perform 1 from public.profiles p where p.id=actor for update;
  select * into existing from public.payment_requests r where r.profile_id=actor and r.idempotency_key=p_idempotency_key;
  if found then
    return jsonb_build_object('id',existing.id,'status',existing.status,'amount',existing.amount,'currency',existing.currency,'created',false);
  end if;
  if exists(select 1 from public.student_entitlements e where e.profile_id=actor and e.scope='whole_platform') then
    raise exception using errcode='55000',message='Permanent access is already active';
  end if;
  if exists(select 1 from public.payment_requests r where r.profile_id=actor and r.status in ('pending','needs_info')) then
    raise exception using errcode='55000',message='An active payment request already exists';
  end if;
  if not exists(select 1 from public.payment_methods m where m.method=p_method and m.active) then
    raise exception using errcode='22023',message='This payment method is unavailable';
  end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='payment-receipts'
    and o.name=p_receipt_path and o.owner_id=actor::text) then
    raise exception using errcode='42501',message='Receipt upload is not authorized';
  end if;
  insert into public.payment_requests(profile_id,method,reference,amount,currency,receipt_path,idempotency_key)
    values(actor,p_method,btrim(p_reference),250,'ETB',p_receipt_path,p_idempotency_key) returning id into request_id;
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
    or p_reference is null or char_length(btrim(p_reference)) not between 1 and 120 then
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
  return jsonb_build_object('id',p_request_id,'status','pending','old_receipt_path',old_request.receipt_path);
end;
$$;
revoke all on function public.student_resubmit_payment(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.student_resubmit_payment(uuid,text,text) to authenticated;

create or replace function public.admin_get_student_operations(p_student_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  select jsonb_build_object(
    'has_permanent_access',exists(select 1 from public.student_entitlements e where e.profile_id=p.id),
    'entitlement',(select jsonb_build_object('id',e.id,'granted_at',e.granted_at,'source_payment_request_id',e.source_payment_request_id)
      from public.student_entitlements e where e.profile_id=p.id and e.scope='whole_platform'),
    'payment_requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'amount',r.amount,
      'currency',r.currency,'method',r.method,'reference',r.reference,'created_at',r.created_at) order by r.created_at desc)
      from public.payment_requests r where r.profile_id=p.id),'[]'::jsonb),
    'payment_review_history',coalesce((select jsonb_agg(jsonb_build_object('payment_request_id',h.payment_request_id,
      'action',h.action,'reason',h.note,'created_at',h.created_at,'actor_email',a.email)
      order by h.created_at desc,h.id desc) from public.payment_review_history h
      join public.payment_requests r on r.id=h.payment_request_id join public.profiles a on a.id=h.actor_id
      where r.profile_id=p.id),'[]'::jsonb),
    'entitlement_revocations',coalesce((select jsonb_agg(jsonb_build_object('entitlement_id',h.entitlement_id,
      'reason',h.reason,'revoked_at',h.revoked_at,'revoked_by',a.email) order by h.revoked_at desc)
      from public.entitlement_revocation_history h join public.profiles a on a.id=h.revoked_by
      where h.profile_id=p.id),'[]'::jsonb))
    into result from public.profiles p where p.id=p_student_id and p.role='student';
  return result;
end;
$$;
revoke all on function public.admin_get_student_operations(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_get_student_operations(uuid) to authenticated;

commit;
