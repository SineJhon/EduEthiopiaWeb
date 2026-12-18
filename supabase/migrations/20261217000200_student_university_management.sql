
begin;

create policy "Students can retain their saved inactive university"
on public.universities
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.university_id = universities.id
  )
);

create policy "Students can edit their profile while retaining an inactive university"
on public.profiles
for update
to authenticated
using (
  id = (select auth.uid())
  and role = 'student'
)
with check (
  id = (select auth.uid())
  and role = 'student'
  and exists (
    select 1
    from public.universities u
    where u.id = profiles.university_id
      and (
        u.active
        or u.id = (
          select p.university_id
          from public.profiles p
          where p.id = (select auth.uid())
        )
      )
  )
);

create unique index universities_normalized_name_unique
on public.universities (
  (
    pg_catalog.lower(
      pg_catalog.regexp_replace(
        pg_catalog.btrim(name),
        '[[:space:]]+',
        ' ',
        'g'
      )
    )
  )
);

create or replace function public.admin_list_students_filtered(
  p_page integer default 1,
  p_page_size integer default 25,
  p_search text default null,
  p_university_id uuid default null,
  p_from date default null,
  p_to date default null,
  p_access text default 'all',
  p_payment text default 'all'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  term text;
  result jsonb;
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_page not between 1 and 10000
    or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
    or p_access not in ('all', 'with_access', 'without_access')
    or p_payment not in ('all', 'pending', 'approved', 'rejected', 'needs_info', 'none')
    or (p_from is not null and p_to is not null and p_from > p_to)
  then
    raise exception using errcode = '22023', message = 'Student filters are invalid';
  end if;

  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      p.id,
      p.full_name,
      p.email,
      p.created_at,
      u.name university,
      exists (
        select 1
        from public.student_entitlements e
        where e.profile_id = p.id
          and e.scope = 'whole_platform'
      ) has_access,
      coalesce(
        (
          select r.status
          from public.payment_requests r
          where r.profile_id = p.id
          order by r.created_at desc
          limit 1
        ),
        'none'
      ) payment_status
    from public.profiles p
    join public.universities u on u.id = p.university_id
    where p.role = 'student'
      and (p_university_id is null or p.university_id = p_university_id)
      and (p_from is null or p.created_at >= p_from::timestamptz)
      and (p_to is null or p.created_at < (p_to + 1)::timestamptz)
      and (
        term is null
        or pg_catalog.strpos(pg_catalog.lower(p.full_name), pg_catalog.lower(term)) > 0
        or pg_catalog.strpos(pg_catalog.lower(p.email), pg_catalog.lower(term)) > 0
      )
  ),
  filtered as (
    select *
    from matched m
    where (
      p_access = 'all'
      or (p_access = 'with_access' and m.has_access)
      or (p_access = 'without_access' and not m.has_access)
    )
    and (p_payment = 'all' or m.payment_status = p_payment)
  ),
  totals as (
    select count(*)::bigint n
    from filtered
  ),
  page_state as (
    select
      n,
      least(
        p_page,
        greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)
      ) pg
    from totals
  ),
  page_rows as (
    select f.*
    from filtered f
    cross join page_state s
    order by f.created_at desc, f.id
    offset ((s.pg - 1) * p_page_size)
    limit p_page_size
  )
  select pg_catalog.jsonb_build_object(
    'total_count', s.n,
    'page', s.pg,
    'page_size', p_page_size,
    'items',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'full_name', r.full_name,
            'email', r.email,
            'university_name', r.university,
            'created_at', r.created_at,
            'has_access', r.has_access,
            'payment_status', r.payment_status
          )
          order by r.created_at desc, r.id
        )
        from page_rows r
      ),
      '[]'::jsonb
    )
  )
  into result
  from page_state s;

  return result;
end;
$$;

create or replace function public.admin_student_management_detail(
  p_student_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  select jsonb_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'email', p.email,
    'university_id', p.university_id,
    'university_name', u.name,
    'created_at', p.created_at,
    'updated_at', p.updated_at,
    'role', p.role,
    'entitlement',
    (
      select jsonb_build_object(
        'id', e.id,
        'granted_at', e.granted_at,
        'source_payment_request_id', e.source_payment_request_id
      )
      from public.student_entitlements e
      where e.profile_id = p.id
        and e.scope = 'whole_platform'
    ),
    'payments',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'method', r.method,
            'reference', r.reference,
            'amount', r.amount,
            'currency', r.currency,
            'status', r.status,
            'created_at', r.created_at,
            'history',
            coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'action', h.action,
                    'reason', h.note,
                    'created_at', h.created_at,
                    'administrator', a.email
                  )
                  order by h.created_at desc
                )
                from public.payment_review_history h
                join public.profiles a on a.id = h.actor_id
                where h.payment_request_id = r.id
              ),
              '[]'::jsonb
            )
          )
          order by r.created_at desc
        )
        from public.payment_requests r
        where r.profile_id = p.id
      ),
      '[]'::jsonb
    ),
    'audit_history',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'action', a.action,
            'target_type', a.target_type,
            'occurred_at', a.occurred_at,
            'before', a.before_context,
            'after', a.after_context
          )
          order by a.occurred_at desc
        )
        from public.admin_audit_logs a
        where a.target_id = p.id::text
      ),
      '[]'::jsonb
    )
  )
  into result
  from public.profiles p
  join public.universities u on u.id = p.university_id
  where p.id = p_student_id
    and p.role = 'student';

  return result;
end;
$$;

create or replace function public.admin_update_student_profile(
  p_student_id uuid,
  p_full_name text,
  p_university_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  before_row jsonb;
  after_row jsonb;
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

  if p_full_name is null
    or char_length(pg_catalog.btrim(p_full_name)) not between 2 and 120
    or p_student_id is null
    or p_university_id is null
  then
    raise exception using errcode = '22023', message = 'Student profile values are invalid';
  end if;

  select jsonb_build_object(
    'full_name', p.full_name,
    'university_id', p.university_id
  )
  into before_row
  from public.profiles p
  where p.id = p_student_id
    and p.role = 'student'
  for update;

  if before_row is null then
    raise exception using errcode = 'P0002', message = 'Student not found';
  end if;

  if not exists (
    select 1
    from public.universities u
    where u.id = p_university_id
      and (
        u.active
        or u.id = (before_row->>'university_id')::uuid
      )
  ) then
    raise exception using errcode = '22023', message = 'Choose an active university';
  end if;

  update public.profiles
  set
    full_name = pg_catalog.btrim(p_full_name),
    university_id = p_university_id
  where id = p_student_id;

  after_row := jsonb_build_object(
    'full_name', pg_catalog.btrim(p_full_name),
    'university_id', p_university_id
  );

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
    'student.profile_updated',
    'student',
    p_student_id::text,
    before_row,
    after_row
  );
end;
$$;

create or replace function public.admin_list_universities(
  p_page integer default 1,
  p_page_size integer default 25,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  term text;
  result jsonb;
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_page not between 1 and 10000
    or p_page_size not between 1 and 50
    or (p_search is not null and char_length(p_search) > 100)
  then
    raise exception using errcode = '22023', message = 'University filters are invalid';
  end if;

  term := nullif(pg_catalog.btrim(p_search), '');

  with matched as (
    select
      u.id,
      u.name,
      u.active,
      u.created_at,
      count(p.id)::bigint student_count
    from public.universities u
    left join public.profiles p
      on p.university_id = u.id
      and p.role = 'student'
    where term is null
      or pg_catalog.strpos(pg_catalog.lower(u.name), pg_catalog.lower(term)) > 0
    group by u.id
  ),
  totals as (
    select count(*)::bigint n
    from matched
  ),
  state as (
    select
      n,
      least(
        p_page,
        greatest(pg_catalog.ceil(n::numeric / p_page_size)::integer, 1)
      ) pg
    from totals
  ),
  rows as (
    select m.*
    from matched m
    cross join state s
    order by m.name
    offset ((s.pg - 1) * p_page_size)
    limit p_page_size
  )
  select jsonb_build_object(
    'total', s.n,
    'page', s.pg,
    'page_size', p_page_size,
    'items',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'name', r.name,
            'active', r.active,
            'created_at', r.created_at,
            'student_count', r.student_count
          )
          order by r.name
        )
        from rows r
      ),
      '[]'::jsonb
    )
  )
  into result
  from state s;

  return result;
end;
$$;

create or replace function public.admin_save_university(
  p_university_id uuid,
  p_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  slug_value text;
  university_id uuid;
  before_row jsonb;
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

  if p_name is null
    or char_length(pg_catalog.btrim(p_name)) not between 2 and 160
  then
    raise exception using errcode = '22023', message = 'University name is invalid';
  end if;

  -- Corrected: use btrim(string, characters), not schema-qualified TRIM syntax.
  slug_value := pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.lower(pg_catalog.btrim(p_name)),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-'
  );

  if slug_value = '' then
    raise exception using errcode = '22023', message = 'University name must contain letters or numbers';
  end if;

  if exists (
    select 1
    from public.universities u
    where pg_catalog.lower(
      pg_catalog.regexp_replace(
        pg_catalog.btrim(u.name),
        '[[:space:]]+',
        ' ',
        'g'
      )
    ) = pg_catalog.lower(
      pg_catalog.regexp_replace(
        pg_catalog.btrim(p_name),
        '[[:space:]]+',
        ' ',
        'g'
      )
    )
    and (p_university_id is null or u.id <> p_university_id)
  ) then
    raise exception using errcode = '23505', message = 'University already exists';
  end if;

  if p_university_id is null then
    insert into public.universities (name, slug)
    values (pg_catalog.btrim(p_name), slug_value)
    returning id into university_id;

    insert into public.admin_audit_logs (
      actor_id,
      action,
      target_type,
      target_id,
      after_context
    )
    values (
      actor,
      'university.created',
      'university',
      university_id::text,
      jsonb_build_object('name', p_name, 'active', true)
    );
  else
    select jsonb_build_object(
      'name', u.name,
      'active', u.active
    )
    into before_row
    from public.universities u
    where u.id = p_university_id
    for update;

    if before_row is null then
      raise exception using errcode = 'P0002', message = 'University not found';
    end if;

    update public.universities
    set
      name = pg_catalog.btrim(p_name),
      slug = slug_value
    where id = p_university_id
    returning id into university_id;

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
      'university.updated',
      'university',
      university_id::text,
      before_row,
      jsonb_build_object('name', p_name)
    );
  end if;

  return university_id;
end;
$$;

create or replace function public.admin_set_university_active(
  p_university_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  old_active boolean;
  uni_name text;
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

  if p_university_id is null or p_active is null then
    raise exception using errcode = '22023', message = 'University state is invalid';
  end if;

  select u.active, u.name
  into old_active, uni_name
  from public.universities u
  where u.id = p_university_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'University not found';
  end if;

  update public.universities
  set active = p_active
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
    'university.status_changed',
    'university',
    p_university_id::text,
    jsonb_build_object('name', uni_name, 'active', old_active),
    jsonb_build_object('name', uni_name, 'active', p_active)
  );
end;
$$;

-- Permanent access protection: this function cannot revoke student access.
create or replace function public.admin_revoke_student_access(
  p_student_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  raise exception using
    errcode = '55000',
    message = 'Permanent student access cannot be revoked';
end;
$$;

revoke all on function
  public.admin_list_students_filtered(integer, integer, text, uuid, date, date, text, text),
  public.admin_student_management_detail(uuid),
  public.admin_update_student_profile(uuid, text, uuid),
  public.admin_list_universities(integer, integer, text),
  public.admin_save_university(uuid, text),
  public.admin_set_university_active(uuid, boolean),
  public.admin_revoke_student_access(uuid, text)
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_list_students_filtered(integer, integer, text, uuid, date, date, text, text),
  public.admin_student_management_detail(uuid),
  public.admin_update_student_profile(uuid, text, uuid),
  public.admin_list_universities(integer, integer, text),
  public.admin_save_university(uuid, text),
  public.admin_set_university_active(uuid, boolean)
to authenticated;

comment on function public.admin_revoke_student_access(uuid, text) is
  'Non-mutating compatibility stub. Approved whole-platform access is permanent; execution is revoked from application roles.';

commit;
