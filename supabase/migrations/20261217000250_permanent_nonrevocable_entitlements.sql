begin;

-- Apply immediately after the migration that introduced this RPC. Preserve
-- that historical migration and its audit records; retire the operation here.
create or replace function public.admin_revoke_student_access(p_student_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  raise exception using errcode='55000',message='Permanent student access cannot be revoked';
end $$;

revoke all on function public.admin_revoke_student_access(uuid,text) from public,anon,authenticated,service_role;
comment on function public.admin_revoke_student_access(uuid,text) is
  'Retired by policy: approved whole-platform access is permanent. Kept as a non-mutating compatibility stub; application roles have no execute grant.';

-- Phase 2 also introduced a separate revocation RPC. Retire it without
-- deleting the function, its historical table, or any audit records.
create or replace function public.admin_revoke_entitlement(p_student_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then
    raise exception using errcode='42501',message='Admin access required';
  end if;
  raise exception using errcode='55000',message='Permanent student access cannot be revoked';
end $$;

revoke all on function public.admin_revoke_entitlement(uuid,text) from public,anon,authenticated,service_role;
comment on function public.admin_revoke_entitlement(uuid,text) is
  'Retired by policy: approved whole-platform access is permanent. Kept as a non-mutating compatibility stub; application roles have no execute grant.';

commit;
