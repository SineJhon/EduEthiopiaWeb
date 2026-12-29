-- Allow students to explicitly overwrite their active (pending or needs_info)
-- payment request receipt and clean up the previous storage object.

create or replace function public.student_overwrite_payment(
  p_method text,
  p_reference text,
  p_receipt_path text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  existing public.payment_requests%rowtype;
  request_id uuid;
begin
  actor := (select auth.uid());
  if not exists(select 1 from public.profiles p where p.id = actor and p.role = 'student') then
    raise exception using errcode = '42501', message = 'Student access required';
  end if;
  if p_method not in ('CBE', 'Telebirr')
    or p_reference is null
    or char_length(btrim(p_reference)) not between 1 and 120
    or p_idempotency_key is null
    or char_length(p_idempotency_key) not between 8 and 100
    or p_receipt_path is null
    or split_part(p_receipt_path, '/', 1) <> actor::text then
    raise exception using errcode = '22023', message = 'Payment request details are invalid';
  end if;

  perform 1 from public.profiles p where p.id = actor for update;

  if exists(select 1 from public.student_entitlements e where e.profile_id = actor and e.scope = 'whole_platform') then
    raise exception using errcode = '55000', message = 'Permanent access is already active';
  end if;
  if not exists(select 1 from public.payment_methods m where m.method = p_method and m.active) then
    raise exception using errcode = '22023', message = 'This payment method is unavailable';
  end if;
  if not exists(
    select 1 from storage.objects o
    where o.bucket_id = 'payment-receipts'
      and o.name = p_receipt_path
      and o.owner_id = actor::text
  ) then
    raise exception using errcode = '42501', message = 'Receipt upload is not authorized';
  end if;

  select * into existing
  from public.payment_requests r
  where r.profile_id = actor
    and r.status in ('pending', 'needs_info')
  order by r.created_at desc
  limit 1
  for update;

  if found then
    update public.payment_requests
    set method = p_method,
        reference = btrim(p_reference),
        receipt_path = p_receipt_path,
        idempotency_key = p_idempotency_key,
        status = 'pending'
    where id = existing.id;

    insert into public.payment_review_history(payment_request_id, actor_id, action, note)
    values (existing.id, actor, 'resubmitted', 'Student overwrote pre-uploaded payment receipt');

    return jsonb_build_object(
      'id', existing.id,
      'status', 'pending',
      'amount', existing.amount,
      'currency', existing.currency,
      'overwritten', true,
      'old_receipt_path', existing.receipt_path
    );
  end if;

  insert into public.payment_requests(
    profile_id, method, reference, amount, currency, receipt_path, idempotency_key
  )
  values (actor, p_method, btrim(p_reference), 250, 'ETB', p_receipt_path, p_idempotency_key)
  returning id into request_id;

  return jsonb_build_object(
    'id', request_id,
    'status', 'pending',
    'amount', 250,
    'currency', 'ETB',
    'overwritten', false,
    'created', true
  );
end;
$$;

revoke all on function public.student_overwrite_payment(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.student_overwrite_payment(text, text, text, text) to authenticated;
