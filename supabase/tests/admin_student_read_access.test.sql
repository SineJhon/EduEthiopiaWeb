begin;
select plan(14);

select ok(
  (select prosecdef from pg_catalog.pg_proc where oid = 'public.admin_list_students(integer,integer,text,uuid)'::regprocedure),
  'directory function runs with its fixed security definer'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_catalog.pg_proc where oid = 'public.admin_list_students(integer,integer,text,uuid)'::regprocedure),
  'directory function has an empty fixed search path'
);
select ok(
  not has_function_privilege('anon', 'public.admin_list_students(integer,integer,text,uuid)', 'execute'),
  'anonymous users cannot execute the directory function'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_list_students(integer,integer,text,uuid)', 'execute'),
  'authenticated users can call the function and are checked inside it'
);
select ok(
  not has_function_privilege('service_role', 'public.admin_list_students(integer,integer,text,uuid)', 'execute'),
  'service role has no direct execute grant'
);
select ok(
  pg_catalog.pg_get_functiondef('public.admin_list_students(integer,integer,text,uuid)'::regprocedure) ilike '%auth.uid()%'
  and pg_catalog.pg_get_functiondef('public.admin_list_students(integer,integer,text,uuid)'::regprocedure) ilike '%role = ''admin''%',
  'directory function checks the current database identity and admin role'
);
select ok(
  not (select proargnames && array['p_actor_id', 'p_user_id', 'p_role'] from pg_catalog.pg_proc where oid = 'public.admin_list_students(integer,integer,text,uuid)'::regprocedure),
  'directory function accepts no browser-supplied actor or role'
);
select ok(
  (select prosecdef from pg_catalog.pg_proc where oid = 'public.admin_get_student(uuid)'::regprocedure)
  and (select proconfig @> array['search_path=""'] from pg_catalog.pg_proc where oid = 'public.admin_get_student(uuid)'::regprocedure),
  'detail function is security definer with an empty fixed search path'
);
select ok(
  not has_function_privilege('anon', 'public.admin_get_student(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_get_student(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.admin_get_student(uuid)', 'execute'),
  'detail function is executable only by authenticated callers'
);
select ok(
  pg_catalog.pg_get_functiondef('public.admin_get_student(uuid)'::regprocedure) ilike '%auth.uid()%'
  and pg_catalog.pg_get_functiondef('public.admin_get_student(uuid)'::regprocedure) ilike '%role = ''admin''%',
  'detail function verifies the current database identity and admin role'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.profiles'::regclass),
  'profiles RLS remains enabled'
);
select ok(
  not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and roles @> array['authenticated']::name[]
      and cmd in ('SELECT', 'ALL')
      and coalesce(qual, '') not ilike '%auth.uid()%'
  ),
  'profiles has no broad authenticated read policy'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select throws_ok(
  $$select public.admin_list_students()$$,
  '42501',
  'Admin access required',
  'a caller without an admin profile cannot list students'
);
select throws_ok(
  $$select public.admin_get_student('00000000-0000-0000-0000-000000000002'::uuid)$$,
  '42501',
  'Admin access required',
  'a caller without an admin profile cannot read student details'
);
select * from finish();
rollback;
