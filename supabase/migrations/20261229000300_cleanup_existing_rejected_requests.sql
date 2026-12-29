-- Clean up pre-existing rejected payment_requests and ensure admin_review_payment deletes payment_review_history first.

create or replace function public.admin_review_payment(
  p_request_id uuid,
  p_action text,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  payment public.payment_requests%rowtype;
  next_status text;
  entitlement_id uuid;
  existed boolean := false;
begin
  actor := (select auth.uid());
  if not exists (select 1 from public.profiles p where p.id = actor and p.role = 'admin') then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  if p_action not in ('approve', 'reject', 'needs_info')
    or p_request_id is null
    or p_reason is null
    or char_length(btrim(p_reason)) > 500
    or (p_action <> 'approve' and char_length(btrim(p_reason)) < 3)
  then
    raise exception using errcode = '22023', message = 'A valid decision and reason are required';
  end if;

  select * into payment
  from public.payment_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Payment request not found';
  end if;
  if payment.status not in ('pending', 'needs_info') then
    raise exception using errcode = '55000', message = 'This request has already been reviewed';
  end if;

  if p_action = 'reject' then
    insert into public.student_payment_rejections (
      id, profile_id, method, reference, amount, currency, reason, created_at
    )
    values (
      payment.id,
      payment.profile_id,
      payment.method,
      payment.reference,
      payment.amount,
      payment.currency,
      btrim(p_reason),
      payment.created_at
    )
    on conflict (id) do update
      set reason = excluded.reason,
          rejected_at = now();

    insert into public.admin_audit_logs (
      actor_id, action, target_type, target_id, before_context, after_context
    )
    values (
      actor,
      'payment.rejected',
      'payment_request',
      payment.id::text,
      jsonb_build_object('status', payment.status, 'method', payment.method, 'reference', payment.reference),
      jsonb_build_object('status', 'rejected', 'deleted', true)
    );

    delete from public.payment_review_history where payment_request_id = payment.id;
    delete from public.payment_requests where id = payment.id;

    return jsonb_build_object(
      'id', payment.id,
      'status', 'rejected',
      'deleted', true,
      'receipt_path', payment.receipt_path
    );
  end if;

  next_status := case p_action when 'approve' then 'approved' else 'needs_info' end;

  if p_action = 'approve' then
    select id into entitlement_id
    from public.student_entitlements
    where profile_id = payment.profile_id and scope = 'whole_platform';
    existed := found;
    if not existed then
      insert into public.student_entitlements (
        profile_id, scope, source_payment_request_id, granted_by
      )
      values (payment.profile_id, 'whole_platform', payment.id, actor)
      on conflict (profile_id, scope) do nothing
      returning id into entitlement_id;
      if entitlement_id is null then
        existed := true;
      end if;
    end if;
  end if;

  update public.payment_requests
  set status = next_status
  where id = payment.id;

  insert into public.payment_review_history (payment_request_id, actor_id, action, note)
  values (payment.id, actor, next_status, btrim(p_reason));

  insert into public.admin_audit_logs (
    actor_id, action, target_type, target_id, before_context, after_context
  )
  values (
    actor,
    'payment.' || next_status,
    'payment_request',
    payment.id::text,
    jsonb_build_object('status', payment.status),
    jsonb_build_object(
      'status', next_status,
      'permanent_access_granted', (p_action = 'approve' and not existed)
    )
  );

  return jsonb_build_object(
    'id', payment.id,
    'status', next_status,
    'permanent_access_granted', (p_action = 'approve' and not existed)
  );
end;
$$;

revoke all on function public.admin_review_payment(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.admin_review_payment(uuid, text, text) to authenticated;

do $$
declare
  rec record;
  rej_reason text;
begin
  for rec in
    select r.id, r.profile_id, r.method, r.reference, r.amount, r.currency, r.receipt_path, r.created_at, r.updated_at
    from public.payment_requests r
    where r.status = 'rejected'
  loop
    select coalesce(nullif(btrim(h.note), ''), 'Payment request was rejected.')
    into rej_reason
    from public.payment_review_history h
    where h.payment_request_id = rec.id
      and h.action = 'rejected'
    order by h.created_at desc, h.id desc
    limit 1;

    insert into public.student_payment_rejections (
      id, profile_id, method, reference, amount, currency, reason, created_at, rejected_at
    )
    values (
      rec.id,
      rec.profile_id,
      rec.method,
      rec.reference,
      rec.amount,
      rec.currency,
      coalesce(rej_reason, 'Payment request was rejected.'),
      rec.created_at,
      rec.updated_at
    )
    on conflict (id) do nothing;

    delete from public.payment_review_history where payment_request_id = rec.id;
    delete from public.payment_requests where id = rec.id;
  end loop;
end $$;
