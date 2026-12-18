begin;

create or replace function public.admin_dashboard_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid;
begin
  actor := (select auth.uid());
  if not exists (select 1 from public.profiles p where p.id = actor and p.role = 'admin') then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  return jsonb_build_object(
    'total_students', (select count(*) from public.profiles p where p.role = 'student'),
    'students_with_permanent_access', (select count(*) from public.student_entitlements e where e.scope = 'whole_platform'),
    'students_without_permanent_access', (select count(*) from public.profiles p where p.role = 'student'
      and not exists (select 1 from public.student_entitlements e where e.profile_id = p.id and e.scope = 'whole_platform')),
    'active_universities', (select count(*) from public.universities u where u.active),
    'pending_payment_requests', (select count(*) from public.payment_requests r where r.status = 'pending'),
    'approved_payments', (select count(*) from public.payment_requests r where r.status = 'approved'),
    'rejected_payments', (select count(*) from public.payment_requests r where r.status = 'rejected'),
    'confirmed_revenue', (select coalesce(sum(r.amount), 0) from public.payment_requests r where r.status = 'approved' and r.currency = 'ETB'),
    'revenue_currency', 'ETB',
    'published_educational_materials', (select count(*) from public.educational_content c where c.status = 'published'),
    'students_by_university', coalesce((select jsonb_agg(jsonb_build_object('university', x.name, 'students', x.student_count)
      order by x.student_count desc, x.name) from (select u.name, count(p.id)::bigint student_count
        from public.universities u left join public.profiles p on p.university_id = u.id and p.role = 'student'
        group by u.id, u.name) x), '[]'::jsonb),
    'recent_registrations', coalesce((select jsonb_agg(jsonb_build_object('full_name', x.full_name, 'email', x.email,
      'university', x.university, 'registered_at', x.created_at) order by x.created_at desc)
      from (select p.full_name, p.email, u.name university, p.created_at from public.profiles p
        join public.universities u on u.id = p.university_id where p.role = 'student'
        order by p.created_at desc limit 5) x), '[]'::jsonb),
    'recent_payments', coalesce((select jsonb_agg(jsonb_build_object('student', x.full_name, 'status', x.status,
      'amount', x.amount, 'currency', x.currency, 'created_at', x.created_at) order by x.created_at desc)
      from (select p.full_name, r.status, r.amount, r.currency, r.created_at from public.payment_requests r
        join public.profiles p on p.id = r.profile_id order by r.created_at desc limit 5) x), '[]'::jsonb),
    'recent_activity', coalesce((select jsonb_agg(jsonb_build_object('action', x.action, 'actor_email', x.email,
      'target_type', x.target_type, 'target_id', x.target_id, 'occurred_at', x.occurred_at) order by x.occurred_at desc)
      from (select a.action, p.email, a.target_type, a.target_id, a.occurred_at from public.admin_audit_logs a
        left join public.profiles p on p.id = a.actor_id order by a.occurred_at desc, a.id desc limit 5) x), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_dashboard_overview() from public, anon, authenticated, service_role;
grant execute on function public.admin_dashboard_overview() to authenticated;
comment on function public.admin_dashboard_overview() is
  'Bounded dashboard aggregates for administrators. Confirmed revenue sums approved ETB payment requests only.';

commit;
