-- Edu Ethiopia production preflight — READ ONLY
-- Target: fqlzpnxqbubeztkiphkd
-- Run through Supabase Dashboard SQL Editor as a role allowed to inspect catalogs.
-- Every executable statement below is SELECT. This script does not apply migrations,
-- write temporary objects, modify rows, or change privileges.
-- Compare profile/account identities with the two owner-approved admin identities.
-- Do not classify records as test/real unless an explicit marker or owner evidence supports it.

/* 1. Verify the migration ledger relation and inspect its actual columns first. */
select to_regclass('supabase_migrations.schema_migrations') as migration_ledger_relation;

select table_schema, table_name, ordinal_position, column_name, data_type, udt_name
from information_schema.columns
where table_schema = 'supabase_migrations'
  and table_name = 'schema_migrations'
order by ordinal_position;

/* 1a. Compare all 13 local versions with recorded ledger versions.
   Version values are extracted from the row JSON, so this does not assume the
   migration table's non-version columns. The catalog query above shows its shape. */
with expected(version) as (
  values
    ('20261209000100'),
    ('20261209000200'),
    ('20261209000300'),
    ('20261210000100'),
    ('20261210000200'),
    ('20261210000300'),
    ('20261214000100'),
    ('20261217000100'),
    ('20261217000200'),
    ('20261217000250'),
    ('20261217000300'),
    ('20261217000400'),
    ('20261217000500')
), recorded(version, rows_found) as (
  select j.value, count(*)::bigint
  from supabase_migrations.schema_migrations m
  cross join lateral jsonb_each_text(to_jsonb(m)) as j(key, value)
  where j.value ~ '^[0-9]{14}$'
  group by j.value
)
select e.version,
       coalesce(r.rows_found, 0) as recorded_rows,
       case coalesce(r.rows_found, 0)
         when 0 then 'NOT RECORDED'
         when 1 then 'recorded once'
         else 'DUPLICATE LEDGER VERSION — STOP'
       end as status
from expected e
left join recorded r using (version)
order by e.version;

/* 1b. Show every recorded 14-digit migration version, including unexpected ones. */
select j.value as recorded_version, count(*)::bigint as row_count
from supabase_migrations.schema_migrations m
cross join lateral jsonb_each_text(to_jsonb(m)) as j(key, value)
where j.value ~ '^[0-9]{14}$'
group by j.value
order by j.value;

/* 2. Required relation inventory. NULL means the relation is absent. */
with expected(schema_name, relation_name, migration_stage) as (
  values
    ('public','profiles','base'),
    ('public','universities','base'),
    ('public','admin_audit_logs','base'),
    ('public','payment_methods','base'),
    ('public','payment_requests','base'),
    ('public','payment_review_history','base'),
    ('public','student_entitlements','base'),
    ('public','educational_content','base'),
    ('public','educational_file_blobs','base'),
    ('public','educational_files','base'),
    ('public','entitlement_revocation_history','Phase 2'),
    ('storage','buckets','Supabase Storage'),
    ('storage','objects','Supabase Storage')
)
select e.schema_name, e.relation_name, e.migration_stage,
       to_regclass(format('%I.%I', e.schema_name, e.relation_name)) as actual_relation
from expected e
order by e.schema_name, e.relation_name;

/* 2a. Compare required base and pending-migration columns with the live catalog.
   Stage labels distinguish expected pending additions from base-schema blockers. */
with expected(schema_name, table_name, column_name, required_by) as (
  values
    ('public','profiles','id','base'),
    ('public','profiles','full_name','base'),
    ('public','profiles','email','base'),
    ('public','profiles','university_id','base'),
    ('public','profiles','role','base'),
    ('public','profiles','created_at','base'),
    ('public','profiles','updated_at','base'),
    ('public','universities','id','base'),
    ('public','universities','name','base'),
    ('public','universities','slug','base'),
    ('public','universities','active','base'),
    ('public','universities','created_at','base'),
    ('public','universities','updated_at','base'),
    ('public','admin_audit_logs','id','base'),
    ('public','admin_audit_logs','actor_id','base'),
    ('public','admin_audit_logs','action','base'),
    ('public','admin_audit_logs','target_type','base'),
    ('public','admin_audit_logs','target_id','base'),
    ('public','admin_audit_logs','occurred_at','base'),
    ('public','admin_audit_logs','before_context','base'),
    ('public','admin_audit_logs','after_context','base'),
    ('public','payment_methods','method','base'),
    ('public','payment_methods','account_holder','base'),
    ('public','payment_methods','account_identifier','base'),
    ('public','payment_methods','instructions','base'),
    ('public','payment_methods','active','base'),
    ('public','payment_methods','updated_at','base'),
    ('public','payment_methods','updated_by','base'),
    ('public','payment_methods','display_order','Stage 4'),
    ('public','payment_methods','additional_info','Stage 4'),
    ('public','payment_requests','id','base'),
    ('public','payment_requests','profile_id','base'),
    ('public','payment_requests','method','base'),
    ('public','payment_requests','reference','base'),
    ('public','payment_requests','amount','base'),
    ('public','payment_requests','currency','base'),
    ('public','payment_requests','status','base'),
    ('public','payment_requests','receipt_path','base'),
    ('public','payment_requests','idempotency_key','base'),
    ('public','payment_requests','created_at','base'),
    ('public','payment_requests','updated_at','base'),
    ('public','payment_review_history','id','base'),
    ('public','payment_review_history','payment_request_id','base'),
    ('public','payment_review_history','actor_id','base'),
    ('public','payment_review_history','action','base'),
    ('public','payment_review_history','note','base'),
    ('public','payment_review_history','created_at','base'),
    ('public','student_entitlements','id','base'),
    ('public','student_entitlements','profile_id','base'),
    ('public','student_entitlements','scope','base'),
    ('public','student_entitlements','source_payment_request_id','base'),
    ('public','student_entitlements','granted_by','base'),
    ('public','student_entitlements','granted_at','base'),
    ('public','student_entitlements','expires_at','base'),
    ('public','educational_content','id','base'),
    ('public','educational_content','title','base'),
    ('public','educational_content','description','base'),
    ('public','educational_content','subject','base'),
    ('public','educational_content','module','base'),
    ('public','educational_content','content_type','base'),
    ('public','educational_content','university_id','base'),
    ('public','educational_content','status','base'),
    ('public','educational_content','current_file_id','base'),
    ('public','educational_content','created_by','base'),
    ('public','educational_content','updated_by','base'),
    ('public','educational_content','created_at','base'),
    ('public','educational_content','updated_at','base'),
    ('public','educational_content','is_free_preview','Stage 5'),
    ('public','educational_file_blobs','sha256','base'),
    ('public','educational_file_blobs','storage_path','base'),
    ('public','educational_file_blobs','mime_type','base'),
    ('public','educational_file_blobs','file_size','base'),
    ('public','educational_file_blobs','uploaded_by','base'),
    ('public','educational_file_blobs','created_at','base'),
    ('public','educational_files','id','base'),
    ('public','educational_files','content_id','base'),
    ('public','educational_files','sha256','base'),
    ('public','educational_files','original_filename','base'),
    ('public','educational_files','uploaded_by','base'),
    ('public','educational_files','created_at','base'),
    ('public','entitlement_revocation_history','id','Phase 2'),
    ('public','entitlement_revocation_history','profile_id','Phase 2'),
    ('public','entitlement_revocation_history','entitlement_id','Phase 2'),
    ('public','entitlement_revocation_history','revoked_by','Phase 2'),
    ('public','entitlement_revocation_history','reason','Phase 2'),
    ('public','entitlement_revocation_history','revoked_at','Phase 2')
)
select e.schema_name, e.table_name, e.column_name, e.required_by,
       c.data_type, c.udt_name, c.is_nullable, c.column_default,
       case when c.column_name is null then 'MISSING / PENDING' else 'present' end as status
from expected e
left join information_schema.columns c
  on c.table_schema = e.schema_name
 and c.table_name = e.table_name
 and c.column_name = e.column_name
order by e.schema_name, e.table_name, e.required_by, e.column_name;

/* 2b. Inspect schema columns that appear to be explicit test/environment markers.
   No test/real classification is inferred if this returns no suitable marker. */
select table_schema, table_name, column_name, data_type
from information_schema.columns
where table_schema in ('public','auth')
  and (column_name ilike '%test%'
       or column_name ilike '%fixture%'
       or column_name ilike '%environment%'
       or column_name ilike '%seed%')
order by table_schema, table_name, column_name;

/* 3. Administrator profile identities. Compare emails with the two approved
   administrators supplied by the owner; this script does not change accounts. */
select p.id, p.email, p.role, p.created_at,
       exists (select 1 from auth.users u where u.id = p.id) as auth_user_exists
from public.profiles p
where p.role = 'admin'
order by p.email, p.id;

select p.role, count(*)::bigint as profile_count,
       count(*) filter (where exists (select 1 from auth.users u where u.id = p.id))::bigint as linked_auth_count
from public.profiles p
group by p.role
order by p.role;

select count(*)::bigint as auth_user_count,
       count(*) filter (where not exists (
         select 1 from public.profiles p where p.id = u.id
       ))::bigint as auth_users_without_profile
from auth.users u;

/* 4. Enumerate all public functions whose name suggests revocation, the payment
   approval RPC, or whose definition may mutate student_entitlements. Each overload is a separate row.
   Includes owner, full definition, raw ACL, explicit PUBLIC EXECUTE, and effective
   role permissions (effective checks include inherited PUBLIC privileges). */
select n.nspname as schema_name,
       p.oid::regprocedure as signature,
       pg_get_userbyid(p.proowner) as owner_name,
       pg_get_function_result(p.oid) as result_type,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       p.proacl as raw_acl,
       coalesce((
         select bool_or(a.grantee = 0 and a.privilege_type = 'EXECUTE')
         from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       ), false) as public_execute,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_execute,
       pg_get_functiondef(p.oid) as function_definition
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname not in ('pg_catalog','information_schema')
  and p.prokind = 'f'
  and (p.proname ilike '%revoke%'
       or p.proname = 'admin_review_payment'
       or (p.prosrc ilike '%student_entitlements%'
           and (p.prosrc ilike '%delete%' or p.prosrc ilike '%update%')))
order by p.proname, p.oid::regprocedure::text;

/* 4a. Effective direct table mutation privileges on permanent entitlements. */
select
  has_table_privilege('anon','public.student_entitlements','INSERT') as anon_insert,
  has_table_privilege('anon','public.student_entitlements','UPDATE') as anon_update,
  has_table_privilege('anon','public.student_entitlements','DELETE') as anon_delete,
  has_table_privilege('anon','public.student_entitlements','TRUNCATE') as anon_truncate,
  has_table_privilege('authenticated','public.student_entitlements','INSERT') as authenticated_insert,
  has_table_privilege('authenticated','public.student_entitlements','UPDATE') as authenticated_update,
  has_table_privilege('authenticated','public.student_entitlements','DELETE') as authenticated_delete,
  has_table_privilege('authenticated','public.student_entitlements','TRUNCATE') as authenticated_truncate,
  has_table_privilege('service_role','public.student_entitlements','INSERT') as service_role_insert,
  has_table_privilege('service_role','public.student_entitlements','UPDATE') as service_role_update,
  has_table_privilege('service_role','public.student_entitlements','DELETE') as service_role_delete,
  has_table_privilege('service_role','public.student_entitlements','TRUNCATE') as service_role_truncate;

/* 5. Data inventory by business status. These are counts, not test/real labels. */
select 'profiles' as relation_name, count(*)::bigint as row_count from public.profiles
union all select 'universities', count(*)::bigint from public.universities
union all select 'admin_audit_logs', count(*)::bigint from public.admin_audit_logs
union all select 'payment_methods', count(*)::bigint from public.payment_methods
union all select 'payment_requests', count(*)::bigint from public.payment_requests
union all select 'payment_review_history', count(*)::bigint from public.payment_review_history
union all select 'student_entitlements', count(*)::bigint from public.student_entitlements
union all select 'educational_content', count(*)::bigint from public.educational_content
union all select 'educational_file_blobs', count(*)::bigint from public.educational_file_blobs
union all select 'educational_files', count(*)::bigint from public.educational_files
order by relation_name;

select role, count(*)::bigint as profile_count
from public.profiles
group by role
order by role;

select active, count(*)::bigint as university_count
from public.universities
group by active
order by active;

/* University collision precheck for the Stage 2 normalized unique index. */
select lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) as normalized_name,
       count(*)::bigint as collision_count,
       array_agg(id order by id) as university_ids,
       array_agg(name order by name) as names
from public.universities
group by 1
having count(*) > 1
order by normalized_name;

select status, method, currency, count(*)::bigint as request_count,
       coalesce(sum(amount), 0)::bigint as amount_total
from public.payment_requests
group by status, method, currency
order by status, method, currency;

/* Payment method state and whether student-facing instruction fields are set.
   JSON extraction avoids assuming Stage 4 optional columns already exist; account
   numbers/instructions themselves are intentionally not returned. */
select to_jsonb(m) ->> 'method' as method,
       to_jsonb(m) ->> 'active' as active,
       nullif(btrim(coalesce(to_jsonb(m) ->> 'account_holder','')), '') is not null as account_holder_configured,
       nullif(btrim(coalesce(to_jsonb(m) ->> 'account_identifier','')), '') is not null as account_identifier_configured,
       nullif(btrim(coalesce(to_jsonb(m) ->> 'instructions','')), '') is not null as instructions_configured,
       to_jsonb(m) ->> 'display_order' as display_order,
       (to_jsonb(m) ? 'additional_info') as additional_info_column_present
from public.payment_methods m
order by to_jsonb(m) ->> 'method';

select scope, (expires_at is null) as permanent_no_expiry,
       count(*)::bigint as entitlement_count
from public.student_entitlements
group by scope, (expires_at is null)
order by scope, permanent_no_expiry;

select status, content_type, count(*)::bigint as content_count
from public.educational_content
group by status, content_type
order by status, content_type;

select (select count(*) from public.payment_review_history)::bigint as payment_review_rows,
       (select count(*) from public.admin_audit_logs)::bigint as admin_audit_rows;

/* 5a. Approved-payment versus active permanent entitlement consistency. */
select count(distinct r.profile_id)::bigint as approved_students_without_whole_platform_entitlement
from public.payment_requests r
where r.status = 'approved'
  and not exists (
    select 1 from public.student_entitlements e
    where e.profile_id = r.profile_id
      and e.scope = 'whole_platform'
      and e.expires_at is null
  );

/* 5b. Classification evidence only. Test-like email patterns are candidates,
   not proof; counts are returned without exposing student email addresses. */
with profile_evidence as (
  select p.role,
         case
           when lower(p.email) like '%test%' or lower(p.email) like '%example.%'
             then 'test-like identifier — owner confirmation required'
           else 'unclassified from schema data'
         end as evidence
  from public.profiles p
)
select role, evidence, count(*)::bigint as profile_count
from profile_evidence
group by role, evidence
order by role, evidence;

/* 6. Constraints and indexes on relevant public tables. Compare these with the
   local migrations, especially normalized university uniqueness, entitlement
   uniqueness/non-expiry, payment status checks, and content/file references. */
select n.nspname as schema_name, t.relname as table_name,
       c.conname as constraint_name, c.contype as constraint_type,
       pg_get_constraintdef(c.oid) as definition
from pg_catalog.pg_constraint c
join pg_catalog.pg_class t on t.oid = c.conrelid
join pg_catalog.pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname in ('profiles','universities','admin_audit_logs','payment_methods',
    'payment_requests','payment_review_history','student_entitlements',
    'educational_content','educational_file_blobs','educational_files',
    'entitlement_revocation_history')
order by t.relname, c.conname;

select schemaname, tablename, indexname, indexdef
from pg_catalog.pg_indexes
where schemaname = 'public'
  and tablename in ('profiles','universities','payment_methods','payment_requests',
    'payment_review_history','student_entitlements','educational_content',
    'educational_file_blobs','educational_files','entitlement_revocation_history')
order by tablename, indexname;

/* 6a. RLS state and all policies on relevant public tables. */
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public','storage')
  and c.relname in ('profiles','universities','admin_audit_logs','payment_methods',
    'payment_requests','payment_review_history','student_entitlements',
    'educational_content','educational_file_blobs','educational_files','objects')
order by n.nspname, c.relname;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_catalog.pg_policies
where (schemaname = 'public' and tablename in (
    'profiles','universities','admin_audit_logs','payment_methods','payment_requests',
    'payment_review_history','student_entitlements','educational_content',
    'educational_file_blobs','educational_files','entitlement_revocation_history'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

/* Table grants on the affected data and Storage object relations. */
select grantee, table_schema, table_name, privilege_type, is_grantable
from information_schema.role_table_grants
where (table_schema = 'public' and table_name in (
    'profiles','universities','admin_audit_logs','payment_methods','payment_requests',
    'payment_review_history','student_entitlements','educational_content',
    'educational_file_blobs','educational_files','entitlement_revocation_history'))
   or (table_schema = 'storage' and table_name in ('objects','buckets'))
order by table_schema, table_name, grantee, privilege_type;

/* 6b. Private buckets and object counts for the two migration-managed buckets.
   to_jsonb avoids assuming optional storage.buckets/object metadata columns. */
with b as (
  select to_jsonb(x) as row_data from storage.buckets x
), o as (
  select to_jsonb(x) as row_data from storage.objects x
)
select b.row_data ->> 'id' as bucket_id,
       b.row_data ->> 'name' as bucket_name,
       b.row_data ->> 'public' as is_public,
       b.row_data ->> 'file_size_limit' as file_size_limit,
       b.row_data -> 'allowed_mime_types' as allowed_mime_types,
       count(o.row_data)::bigint as object_count
from b
left join o on o.row_data ->> 'bucket_id' = b.row_data ->> 'id'
where b.row_data ->> 'id' in ('payment-receipts','educational-materials')
group by b.row_data
order by bucket_id;

/* 7. Critical review gates (manual interpretation required):
   - Ledger should be a single six-version prefix for a fresh target; any extra,
     duplicate, or partially applied version requires reconciliation.
   - Base columns/tables must exist. Stage 4/5 columns and Phase 2 history table
     may be absent if not manually added; unexpected partial presence is drift.
   - Exactly two profile rows should have role=admin and both must match the
     owner-approved identities. This SQL does not enforce an allowlist.
   - With only the six base migrations recorded, no revoke RPC is expected;
     investigate any found overload as possible schema drift. Before application
     access is enabled after the pending migrations, every revoke signature must
     be a non-mutating stub with no EXECUTE for PUBLIC/anon/authenticated/
     service_role. Any destructive definition or effective grant is a blocker.
   - Direct entitlement table mutation privileges should be false for app roles.
   - University duplicates should be zero before the normalized unique index.
   - Approved students without a non-expiring whole_platform entitlement should
     be zero or require manual review; never auto-restore or delete records.
   - Buckets should be private and policies should match the local migrations.
   - This script deliberately does not decide whether a person/payment/file is
     test or real unless an explicit marker or owner-confirmed identity supports it.
*/
