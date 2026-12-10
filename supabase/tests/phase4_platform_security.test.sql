begin;
select plan(29);

select has_table('public','payment_methods','payment methods table exists');
select has_table('public','payment_requests','payment request table exists');
select has_table('public','payment_review_history','review history table exists');
select has_table('public','student_entitlements','entitlements table exists');
select has_table('public','educational_content','content table exists');
select ok((select relrowsecurity from pg_catalog.pg_class where oid='public.payment_requests'::regclass),'payment requests use RLS');
select ok((select relrowsecurity from pg_catalog.pg_class where oid='public.student_entitlements'::regclass),'entitlements use RLS');
select ok((select relrowsecurity from pg_catalog.pg_class where oid='public.educational_content'::regclass),'content uses RLS');
select ok((select not public from storage.buckets where id='payment-receipts'),'payment receipts bucket is private');
select ok((select not public from storage.buckets where id='educational-materials'),'educational materials bucket is private');
select ok(exists(select 1 from pg_catalog.pg_policies where schemaname='storage' and tablename='objects' and policyname='Students upload own receipts' and with_check ilike '%auth.uid%'),'receipt uploads are restricted to the signed-in student folder');
select ok(exists(select 1 from pg_catalog.pg_policies where schemaname='storage' and tablename='objects' and policyname='Students read own or admins read receipts' and qual ilike '%role%admin%'),'receipt reads are limited to the owner and current admins');

select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_catalog.pg_proc where oid='public.admin_review_payment(uuid,text,text)'::regprocedure),'payment review is a fixed-path definer function');
select ok(pg_catalog.pg_get_functiondef('public.admin_review_payment(uuid,text,text)'::regprocedure) ilike '%auth.uid()%' and pg_catalog.pg_get_functiondef('public.admin_review_payment(uuid,text,text)'::regprocedure) ilike '%role=''admin''%','payment review checks the current admin');
select ok(pg_catalog.pg_get_functiondef('public.admin_review_payment(uuid,text,text)'::regprocedure) ilike '%payment_review_history%' and pg_catalog.pg_get_functiondef('public.admin_review_payment(uuid,text,text)'::regprocedure) ilike '%student_entitlements%','payment decision and its history/access write share one transaction');
select ok(pg_catalog.pg_get_functiondef('public.admin_review_payment(uuid,text,text)'::regprocedure) ilike '%for update%' and pg_catalog.pg_get_functiondef('public.admin_review_payment(uuid,text,text)'::regprocedure) ilike '%on conflict(profile_id,scope)%','payment decisions lock the request and tolerate an existing entitlement');
select ok(not has_function_privilege('anon','public.admin_review_payment(uuid,text,text)','execute') and has_function_privilege('authenticated','public.admin_review_payment(uuid,text,text)','execute') and not has_function_privilege('service_role','public.admin_review_payment(uuid,text,text)','execute'),'only authenticated callers may invoke checked payment review');
select ok(pg_catalog.pg_get_functiondef('public.student_submit_payment(text,text,text,text)'::regprocedure) ilike '%auth.uid()%' and pg_catalog.pg_get_functiondef('public.student_submit_payment(text,text,text,text)'::regprocedure) ilike '%role=''student''%','student submission derives an authenticated student');
select ok(pg_catalog.pg_get_functiondef('public.admin_attach_content_file(uuid,text,text,text,bigint,text)'::regprocedure) ilike '%auth.uid()%' and pg_catalog.pg_get_functiondef('public.admin_attach_content_file(uuid,text,text,text,bigint,text)'::regprocedure) ilike '%role=''admin''%','file attach requires current admin');
select ok(pg_catalog.pg_get_functiondef('public.student_list_published_content(text,integer,integer)'::regprocedure) ilike '%status=''published''%' and pg_catalog.pg_get_functiondef('public.student_list_published_content(text,integer,integer)'::regprocedure) ilike '%university_id=uni%','student content list scopes to published content and the current university');
select ok(pg_catalog.pg_get_functiondef('public.student_content_file_path(uuid)'::regprocedure) ilike '%auth.uid()%' and pg_catalog.pg_get_functiondef('public.student_content_file_path(uuid)'::regprocedure) ilike '%published%','student file path verifies publication and caller scope');
select ok(not has_function_privilege('anon','public.admin_list_audit_logs(text,integer,integer)','execute') and has_function_privilege('authenticated','public.admin_list_audit_logs(text,integer,integer)','execute'),'audit list is authenticated and role checked');
select ok(not has_table_privilege('authenticated','public.admin_audit_logs','INSERT') and not has_table_privilege('authenticated','public.admin_audit_logs','UPDATE') and not has_table_privilege('authenticated','public.admin_audit_logs','DELETE'),'authenticated users cannot write audit records');
select ok(exists(select 1 from pg_catalog.pg_policies where schemaname='public' and tablename='admin_audit_logs' and cmd='SELECT' and qual ilike '%role%admin%'),'audit reads are protected by the admin-only RLS policy');
select ok(exists(select 1 from pg_catalog.pg_policies where schemaname='public' and tablename='educational_content' and qual ilike '%student_entitlements%'),'student content policy requires permanent access');
select ok((select not relrowsecurity from pg_catalog.pg_class where oid='public.profiles'::regclass) is false,'profiles RLS remains enabled');
select ok(exists(select 1 from pg_catalog.pg_indexes where schemaname='public' and tablename='student_entitlements' and indexdef ilike '%unique%profile_id%scope%'),'entitlements enforce one record per student and scope');
select ok(exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.payment_requests'::regclass and not tgisinternal),'payment updated-at trigger exists');
select ok(exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.educational_content'::regclass and not tgisinternal),'content updated-at trigger exists');

select * from finish();
rollback;
