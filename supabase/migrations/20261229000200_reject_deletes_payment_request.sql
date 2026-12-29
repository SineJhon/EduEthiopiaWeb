-- Delete rejected payment requests from payment_requests & storage while keeping student rejection notices for the app.

create table if not exists public.student_payment_rejections (
  id uuid primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  method text not null,
  reference text not null,
  amount numeric(12, 2) not null,
  currency text not null,
  reason text not null,
  created_at timestamptz not null,
  rejected_at timestamptz not null default now()
);

create index if not exists student_payment_rejections_profile_idx
  on public.student_payment_rejections (profile_id, created_at desc);

alter table public.student_payment_rejections enable row level security;
revoke all on public.student_payment_rejections from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Admins remove unreferenced receipts'
  ) then
    create policy "Admins remove unreferenced receipts"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'payment-receipts'
        and exists (
          select 1 from public.profiles p
          where p.id = (select auth.uid())
            and p.role = 'admin'
        )
        and not exists (
          select 1 from public.payment_requests r
          where r.receipt_path = name
        )
      );
  end if;
end $$;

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

create or replace function public.student_list_payment_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid;
  result jsonb;
begin
  actor := (select auth.uid());
  if not exists (select 1 from public.profiles p where p.id = actor and p.role = 'student') then
    raise exception using errcode = '42501', message = 'Student access required';
  end if;

  select coalesce(jsonb_agg(item order by (item->>'created_at') desc), '[]'::jsonb)
  into result
  from (
    select jsonb_build_object(
      'id', r.id,
      'method', r.method,
      'reference', r.reference,
      'amount', r.amount,
      'currency', r.currency,
      'status', r.status,
      'created_at', r.created_at,
      'updated_at', r.updated_at,
      'plan', 'Whole-platform access',
      'reason', (
        select h.note from public.payment_review_history h
        where h.payment_request_id = r.id and h.action in ('rejected', 'needs_info')
        order by h.created_at desc, h.id desc
        limit 1
      ),
      'history', coalesce((
        select jsonb_agg(
          jsonb_build_object('action', h.action, 'reason', h.note, 'created_at', h.created_at)
          order by h.created_at desc, h.id desc
        )
        from public.payment_review_history h
        where h.payment_request_id = r.id
      ), '[]'::jsonb)
    ) as item
    from public.payment_requests r
    where r.profile_id = actor

    union all

    select jsonb_build_object(
      'id', rej.id,
      'method', rej.method,
      'reference', rej.reference,
      'amount', rej.amount,
      'currency', rej.currency,
      'status', 'rejected',
      'created_at', rej.created_at,
      'updated_at', rej.rejected_at,
      'plan', 'Whole-platform access',
      'reason', rej.reason,
      'history', jsonb_build_array(
        jsonb_build_object('action', 'rejected', 'reason', rej.reason, 'created_at', rej.rejected_at)
      )
    ) as item
    from public.student_payment_rejections rej
    where rej.profile_id = actor
  ) requests;

  return jsonb_build_object('requests', coalesce(result, '[]'::jsonb));
end;
$$;

revoke all on function public.student_list_payment_requests() from public, anon, authenticated, service_role;
grant execute on function public.student_list_payment_requests() to authenticated;
