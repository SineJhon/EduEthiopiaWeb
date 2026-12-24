-- Allow administrators to delete unused universities safely with audit logging.

create or replace function public.admin_delete_university(
  p_university_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  uni_name text;
  uni_active boolean;
begin
  actor := (select auth.uid());

  if not exists (
    select 1
    from public.profiles p
    where p.id = actor
      and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_university_id is null then
    raise exception using errcode = '22023', message = 'University identifier is invalid';
  end if;

  select u.name, u.active
  into uni_name, uni_active
  from public.universities u
  where u.id = p_university_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'University not found';
  end if;

  if exists (
    select 1 from public.profiles p where p.university_id = p_university_id
  ) or exists (
    select 1 from public.educational_content c where c.university_id = p_university_id
  ) then
    raise exception using
      errcode = '23503',
      message = 'University has linked students or content and cannot be deleted';
  end if;

  delete from public.universities
  where id = p_university_id;

  insert into public.admin_audit_logs (
    actor_id,
    action,
    target_type,
    target_id,
    before_context,
    after_context
  )
  values (
    actor,
    'university.deleted',
    'university',
    p_university_id::text,
    jsonb_build_object('name', uni_name, 'active', uni_active),
    null
  );
end;
$$;

revoke all on function public.admin_delete_university(uuid) from public, anon;
grant execute on function public.admin_delete_university(uuid) to authenticated;
