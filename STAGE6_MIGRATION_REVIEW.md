# Edu Ethiopia Stage 6 — Migration Recovery and Database Readiness

**Review date:** 2026-12-17  
**Scope:** Local source, Git object, and migration inventory review, supplemented by SQL Editor results reported by the project owner. I did not connect to Supabase or independently rerun the reported queries. No database changes or migrations were applied.

## Database findings and evidence classification

The results below are **reported by the owner from Supabase SQL Editor; I did not connect to the project or independently rerun these checks**. The configured public URL was previously inspected locally and matches project reference `fqlzpnxqbubeztkiphkd`.

The owner reports that the ledger check returned six rows matching the base prefix, the university collision query succeeded with zero rows, and the approved-payment/no-entitlement query succeeded with zero rows. Other record counts/classification were not supplied. Re-run the included checks at the start of the supervised session.

- Migration ledger check: succeeded, six rows exactly matching base migrations 1-6.
- University normalized-name collision query: succeeded; zero rows.
- Approved payment without active whole-platform entitlement: query succeeded, zero rows.
- Counts and test/real classification of other records and storage objects were not supplied by those checks.

The owner states there are no real student accounts and no content uploads; any present records are test/development data. This is owner-provided context, not a query result or record-level classification. The supplied checks identify no cleanup need, but they do not enumerate remaining test records. No cleanup is recommended or authorized; preserve payment, entitlement, and audit history.

Still verify admin account count/identities, full schema and policy/function/ACL drift, counts/classification of other records and storage objects, and payment-method configuration during the supervised session. I did not independently connect to Supabase; retain the query text, timestamp, target project, and aggregate results while minimizing personal data.

## Migration inventory and exact application order

Apply in timestamp order, after reconciling the target database's actual migration history:

1. `20261209000100_profiles_and_universities.sql` — profiles, universities, signup trigger, profile RLS.
2. `20261209000200_admin_audit_foundation.sql` — append-only audit table and admin read policy.
3. `20261209000300_admin_student_read_access.sql` — administrator student read RPCs.
4. `20261210000100_platform_operations.sql` — payments, methods, review history, entitlements, receipt bucket, payment and access RPCs.
5. `20261210000200_educational_content_storage.sql` — educational metadata, private material bucket, content/file RPCs and policies.
6. `20261210000300_admin_reporting.sql` — reporting RPCs.
7. `20261214000100_phase2_payments_and_entitlement_revocation.sql` — recovered Phase 2 changes (details below).
8. `20261217000100_admin_dashboard_foundation.sql` — dashboard overview RPC replacement.
9. `20261217000200_student_university_management.sql` — university uniqueness/management and student management RPCs; historically introduced `admin_revoke_student_access`.
10. `20261217000250_permanent_nonrevocable_entitlements.sql` — disables both historical entitlement-revocation RPCs without deleting history.
11. `20261217000300_payment_management_reporting.sql` — filtered payment/access reporting and payment detail RPCs.
12. `20261217000400_payment_method_management.sql` — payment method ordering, extra information, and audited settings RPC.
13. `20261217000500_educational_content_management.sql` — free-preview tier, content management, and student access RPC replacements.

The Phase 2 migration timestamp precedes all Stage 6 migrations and depends on the base schema from migrations 1–4. Stage 1–5 migrations depend on the base schema and in some cases deliberately replace existing RPCs with the same signatures. Corrected migrations 7 and 9 define disabled stubs from their first commit; migration 10 repeats that protection after both signatures exist.

### Complete migration comparison

The six owner-reported applied versions are a clean prefix of the 13-file local sequence. The remaining seven are unrecorded in the supplied ledger. “Unrecorded” does not prove no equivalent objects were created manually; catalog checks are required before running them.

| Order | Local migration | Reported target state | Key changes/dependencies and review notes |
|---:|---|---|---|
| 1 | `20261209000100_profiles_and_universities.sql` | Applied | Creates profiles/universities, student signup trigger and RLS. Confirm exact live definitions. |
| 2 | `20261209000200_admin_audit_foundation.sql` | Applied | Creates audit log and admin read policy; verify app roles cannot update/delete. |
| 3 | `20261209000300_admin_student_read_access.sql` | Applied | Creates admin student-list/detail RPCs. |
| 4 | `20261210000100_platform_operations.sql` | Applied | Payment methods/requests/review, permanent entitlement table, private receipt bucket and core RPCs. Seeds CBE/Telebirr. The reported relationship/columns match this base schema. |
| 5 | `20261210000200_educational_content_storage.sql` | Applied | Adds remote educational metadata/files, private bucket, storage policies and content RPCs. Does not touch bundled Flutter assets. |
| 6 | `20261210000300_admin_reporting.sql` | Applied | Base reporting RPCs, later intentionally replaced by Stage 1/3. |
| 7 | `20261214000100_phase2_payments_and_entitlement_revocation.sql` | Not recorded | Adds revocation history table/index/policy and replaces submit/resubmit/student operations. The proposed local version preserves the historical function signature as a throwing stub and revokes all execute privileges in this same migration transaction; it never commits a callable destructive function. `CREATE TABLE IF NOT EXISTS` does not validate a manually existing table's shape. |
| 8 | `20261217000100_admin_dashboard_foundation.sql` | Not recorded | Replaces dashboard overview RPC; depends on base profiles, universities, payments and audit. |
| 9 | `20261217000200_student_university_management.sql` | Not recorded | Adds normalized university unique index and admin student/university RPCs. The proposed local version defines the second revoke signature only as a throwing stub and does not grant execute; recheck collisions after freezing university writes. |
| 10 | `20261217000250_permanent_nonrevocable_entitlements.sql` | Not recorded | Replaces both revoke functions with non-mutating stubs and revokes execute again as defense in depth. Verify bodies and ACLs after execution. |
| 11 | `20261217000300_payment_management_reporting.sql` | Not recorded | Adds payment filtering/statistics and entitlement listing/detail RPCs. Some historical revocation display reads Stage 2 audit target format and may omit Phase 2 history-table rows. |
| 12 | `20261217000400_payment_method_management.sql` | Not recorded | Adds payment-method ordering/details and audited admin RPCs; updates seeded display ordering. No method deletion, preserving request foreign keys. Ensure student methods are configured/active before new submissions. |
| 13 | `20261217000500_educational_content_management.sql` | Not recorded | Adds `is_free_preview NOT NULL DEFAULT false`, preview index and management/student access RPCs. Existing content defaults to premium; verify metadata/object counts first. Does not remove bundled assets. |

Potential schema drift remains: the migration ledger only records applied migration versions, not manual SQL. Inspect full columns/constraints, same-name RPCs and return types, grants, `pg_policies`, indexes, storage buckets/policies, and any later-stage objects before execution. Specifically check for `entitlement_revocation_history`, `universities_normalized_name_unique`, `payment_methods.display_order`, `payment_methods.additional_info`, `educational_content.is_free_preview`, and the later RPC signatures. The owner-reported relationship fields are expected from item 4 and do not prove the rest of the catalog matches.

### Missing migration investigation

The named Phase 2 file was absent from the working tree and ordinary branch history. `git fsck --full --no-reflogs --unreachable` found its original SQL blob `d48895364f1237b9288a53a5572c28f1ebac0865` (10,173 bytes); that original defined a destructive revoke RPC. The recovered file was initially restored verbatim, then amended locally while still unapplied so the revoke signature is a disabled stub. The original Git blob remains available for provenance; the current local file intentionally no longer hashes to it. Other unreachable snapshots contained empty files and were not used. Recovery and amendment do not establish database application state.

The same old snapshot contained `supabase/tests/phase2_payments_entitlements_security.test.sql`. Its assertions expect entitlement revocation to work, so it is obsolete under the confirmed permanent-access rule and must not be treated as a current passing security test. Replace its revocation expectation with assertions that the later retirement migration blocks mutation.

The recovered migration defines:

- `entitlement_revocation_history`, its profile/time index, RLS, authenticated admin-only SELECT policy, and grants. Preserve this table and every row as historical evidence.
- Original `admin_revoke_entitlement(uuid,text)` history: the recovered blob inserted revocation history, deleted an entitlement and wrote an audit event. The corrected unapplied migration replaces it with an admin-checked exception stub and removes execute grants. The history table remains read-only to admins so past records are preserved.
- Replacements for `student_submit_payment(text,text,text,text)`, `student_resubmit_payment(uuid,text,text)`, and `admin_get_student_operations(uuid)`. They serialize submission, prevent another active request or payment after active entitlement, validate active CBE/Telebirr and owned receipt objects, replace the latest receipt, write review history, and expose payment/revocation history to admins.

The base migration already defines these payment/student functions, but not all Phase 2 behavior is equivalent: Phase 2 adds the one-active-request and already-entitled checks, the `old_receipt_path` response, and revocation-history reporting/table. The Stage 2 migration independently defined a second revocation RPC, `admin_revoke_student_access(uuid,text)`, which is also retired by 00250. Do not omit Phase 2 merely because function names already occur in the base migration.

## Required read-only pre-migration checks

The owner reports that both checks below were run successfully in Supabase SQL Editor and returned zero rows. Re-run them against the target at the start of the supervised session; they are read-only reports.

### Normalized university collisions

```sql
select lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) as normalized_name,
       count(*) as records,
       array_agg(id order by id) as university_ids,
       array_agg(name order by name) as names
from public.universities
group by 1
having count(*) > 1;
```

The reported run returned zero rows. The Stage 2 normalized unique index can fail if a later write introduces a collision, so freeze university writes and recheck immediately before applying item 9. Do not merge or delete universities automatically.

### Approved students with no current whole-platform entitlement

The owner-reported run returned zero rows. This query reports each student who has an approved payment but no current entitlement, together with payment/review history and known revocation sources. Re-run immediately before migrations; any row requires manual review, not automatic restoration.

```sql
with approved_students as (
  select distinct r.profile_id
  from public.payment_requests r
  where r.status = 'approved'
), missing_access as (
  select s.profile_id
  from approved_students s
  where not exists (
    select 1 from public.student_entitlements e
    where e.profile_id = s.profile_id and e.scope = 'whole_platform'
  )
)
select p.id as student_id,
       p.full_name,
       u.name as university,
       au.email,
       coalesce((
         select jsonb_agg(jsonb_build_object(
           'payment_request_id', r.id,
           'status', r.status,
           'amount', r.amount,
           'currency', r.currency,
           'method', r.method,
           'reference', r.reference,
           'submitted_at', r.created_at,
           'reviews', coalesce((
             select jsonb_agg(jsonb_build_object(
               'action', h.action,
               'note', h.note,
               'reviewed_at', h.created_at,
               'administrator_id', h.actor_id
             ) order by h.created_at, h.id)
             from public.payment_review_history h
             where h.payment_request_id = r.id
           ), '[]'::jsonb)
         ) order by r.created_at desc)
         from public.payment_requests r
         where r.profile_id = p.id
       ), '[]'::jsonb) as approved_payment_history,
       coalesce((
         select jsonb_agg(jsonb_build_object(
           'entitlement_id', h.entitlement_id,
           'reason', h.reason,
           'revoked_at', h.revoked_at,
           'administrator_id', h.revoked_by,
           'source', 'entitlement_revocation_history'
         ) order by h.revoked_at)
         from public.entitlement_revocation_history h
         where h.profile_id = p.id
       ), '[]'::jsonb) as phase2_revocation_history,
       coalesce((
         select jsonb_agg(jsonb_build_object(
           'action', a.action,
           'target_type', a.target_type,
           'target_id', a.target_id,
           'before', a.before_context,
           'after', a.after_context,
           'created_at', a.created_at,
           'administrator_id', a.actor_id,
           'source', 'admin_audit_logs'
         ) order by a.created_at)
         from public.admin_audit_logs a
         where a.action = 'entitlement.revoked'
           and (
             (a.target_type = 'student' and a.target_id = p.id::text)
             or (a.target_type = 'student_entitlement' and exists (
               select 1 from public.entitlement_revocation_history h
               where h.profile_id = p.id and h.entitlement_id::text = a.target_id
             ))
           )
       ), '[]'::jsonb) as matching_revocation_audit
from missing_access m
join public.profiles p on p.id = m.profile_id
left join public.universities u on u.id = p.university_id
left join auth.users au on au.id = p.id
order by p.full_name, p.id;
```

**Review limitation:** Phase 2 audit events identify the entitlement UUID, while Stage 2 audit events identify the student UUID. The query joins the Phase 2 audit target to the retained revocation-history table. If that history table is absent in the target database, inspect all `entitlement.revoked` audit rows manually because the profile association may not be recoverable from that audit row alone. Some approved students without access may have another cause; do not infer revocation or restore entitlement automatically. Compare payment, review, entitlement, revocation-history, and audit records student by student.

### Target schema and migration history

Before migration, compare the target's Supabase migration ledger and schema against every file above: profiles/role, active universities, payment statuses and methods, review history, entitlement scope/expiry constraints, audit columns, content/file tables, storage buckets/policies, indexes, function signatures, grants, and RLS. Checkout timestamps are not evidence of production application. In particular verify whether the recovered Phase 2 migration was already applied under its version; do not blindly re-run it or mark it applied based only on source.

## Permanent-access security findings

- Confirmed policy: only the latest receipt is retained; approved `whole_platform` access is permanent and non-revocable; pending/needs-info requests remain reviewable, including rejection; approved payment and audit history are preserved.
- Approval in the base `admin_review_payment` locks the request and atomically updates status, writes payment review history, inserts the entitlement with `expires_at` null, and writes the audit row. Duplicate entitlement insertion is prevented by the unique profile/scope constraint and `ON CONFLICT` handling. The payment row lock prevents two concurrent approvals of the same request.
- Rejection is limited to eligible pending/needs-info requests and updates only that payment decision/review/audit data. It does not remove an existing entitlement. The Phase 2 submission function blocks new requests when permanent access is active.
- The 00250 migration now replaces **both** historical destructive functions (`admin_revoke_student_access` and `admin_revoke_entitlement`) with admin-checked exceptions, revokes execute from `public`, `anon`, `authenticated`, and `service_role`, and does not delete entitlements or history. The old definitions remain in historical migrations for provenance. Do not drop historical functions/tables or rewrite old migrations; apply the additive retirement migration after both definitions. Ensure there are no separately created overloads or direct entitlement DELETE grants in the target schema.
- Current Next.js student detail and Full Access UI no longer offer revocation; the student detail API has no revoke mutation; the client RPC type declaration is removed. Source checks must still be repeated against the exact application bundle and target RPC ACLs before launch.
- The recovered Phase 2 `admin_get_student_operations` can report `entitlement_revocation_history`. The Stage 2 student detail RPC and Stage 3 entitlement listing primarily use audit rows and may not display all older Phase 2 revocation records. Keep the history table and use the preflight report/manual review above; do not treat absence from a current UI as absence of history.
- Direct table writes are restricted by RLS/grants in the source migrations. Verify target grants explicitly; revoking RPC execute does not by itself prevent a privileged database owner from changing records.
- `SECURITY DEFINER` routines inspected use an empty `search_path`, qualified names, and independent `auth.uid()` role checks. Verify exact deployed function definitions and ACLs after migration.

### Latest-receipt replacement

The student route checks ownership and `needs_info`, uploads the new private object first, then calls the locked resubmission RPC that replaces `receipt_path` and records review history. If the RPC fails, it removes the new upload and the previous reference remains. On success it removes the old object using the student Storage policy; cleanup is best-effort, so failed cleanup can leave an unreferenced private object for later review. The route uses the RPC-returned old path internally and returns only request id/status to Flutter. No receipt-version table or receipt archive is created. Confirm the target storage owner semantics and delete policy support removal of the prior object by its student owner.

## Storage policy requirements

- `payment-receipts` and educational material buckets must remain private. Student receipt object paths must be bound to the authenticated student's UID; only authorized administrators may read receipts for review. Signed receipt URLs are short-lived (60 seconds in the current admin route).
- Educational object delivery must re-check published status, audience/university scope, preview or active `whole_platform` entitlement server-side before signing (current link lifetime 300 seconds). Preserve existing bundled Flutter files and offline downloads.
- Verify bucket existence, MIME/size limits, object ownership metadata, insert/select/delete policies, signed URL expiration, and cleanup behavior on the target. No public bucket or service-role secret in browser code.

## Implementation consistency review

The revocation assessment was revised after the migration edits below: use the “Current recommendation after revocation correction” section as the current status; any earlier wording that describes a callable gap is superseded by the corrected pending SQL.

| Business rule | Local source finding | Status / caveat |
|---|---|---|
| Exactly two website administrators | Admin authorization is role-based (`profiles.role='admin'`); the source does not enforce a two-account allowlist. | Not database-verified. Query current admin count/identities and compare with the two intended accounts. If exactly two must be technically enforced, add a separately reviewed allowlist/provisioning control; do not change recovery/auth in this migration run. |
| Admin cannot sign into Flutter student app | Next.js `/api/auth/login` verifies the profile role is `student` and rejects admin profiles with 403. Flutter calls that endpoint. | Source-reviewed; no live Auth sign-in was performed. |
| Student signup remains available | Signup API uses Supabase Auth sign-up, checks active university, and base `handle_new_auth_user` trigger sets role to student. | Source-reviewed; keep this route/trigger and test signup after migration. |
| Manual CBE/Telebirr payment | The plan/request API accepts only CBE and Telebirr; database submit RPC checks method active; administrator review is explicit. | Source-reviewed; actual methods may still be inactive/unconfigured. Verify settings before opening submissions. |
| Latest receipt only | Resubmission uploads replacement first, atomically updates current `receipt_path`, writes review history, and then attempts cleanup of old object. | Source-reviewed; cleanup is best-effort and an orphan may remain on Storage failure. No version/archive table is introduced. |
| Approved payment = permanent whole-platform access | Approval locks eligible request and atomically records approval, review/audit, and `whole_platform` entitlement with no expiry. | Source-reviewed. Reported SQL consistency query returned zero missing-entitlement rows. |
| Approved access cannot be revoked | Current admin UI/API omit revoke action. Historical Phase 2 and Stage 2 migrations grant destructive RPCs; local 00250 replaces both with throwing stubs and revokes execute. | Source-reviewed but a migration-window exposure remains: item 7 and item 9 each commit a callable revoke RPC before item 10 retires both. Do not proceed until the session plan prevents app-role calls during that interval or the unapplied migration set is safely amended and reviewed. |
| Free previews stay free | Stage 5 tags previews and student metadata/file RPCs permit `is_free_preview` independently of entitlement; premium requires permanent entitlement. | Source-reviewed. Existing metadata defaults to premium; content counts and any existing tier labels still need target inspection. |
| Bundled/offline Flutter materials remain | Local PDF reader still loads bundled files through `rootBundle`, maintains device download behavior; remote content is an additional library/path. | Source-reviewed. No Flutter files or bundled assets are changed by this migration plan. Remote downloaded files remain on device even if remote access changes. |
| Remote content management is additive | Base remote schema is extended with metadata/tier/admin RPCs and private storage; local asset paths remain. | Source-reviewed. User reports no uploaded learning content, but metadata and bucket object counts were not supplied. Stage 5 metadata and access-tier writes are separate transactions. |

## Ordered supervised migration execution plan

Do not run migrations until the preflight gate succeeds. The six reported applied versions must be rechecked in the target ledger at session start. Make a backup/snapshot according to the operator's recovery process; keep student, payment, entitlement, audit, and Storage records. Do not reset or clean up test data as part of this plan.

### Preflight gate

1. Confirm project reference `fqlzpnxqbubeztkiphkd` in the SQL Editor and in the operator's deployment target.
2. Re-run the migration ledger query; require the exact six-version prefix and compare it to the table above.
3. Re-run the normalized university collision query after temporarily freezing university writes; require zero rows.
4. Re-run approved-payment/no-active-entitlement query; require zero rows or stop for student-by-student review. The owner already reports zero rows, but repeat immediately before applying.
5. Run read-only counts/classification for profiles/auth users by role, universities, payment requests by status, entitlements, payment review/audit rows, educational content metadata, and object counts for both private buckets. Compare admin identities to the two intended administrators and mark test records using owner-approved identifiers. No record cleanup is authorized by this plan.
   For the website-admin count, the operator can run:

   ```sql
   select id, email, created_at
   from public.profiles
   where role = 'admin'
   order by email, id;
   ```

   Confirm the result is exactly the two intended accounts. The application currently authorizes any profile with the admin role; the count/identity requirement is not enforced as a two-account allowlist in source.
6. Compare catalog state against all 13 local files, including the manually drift-prone objects listed above. Stop if later-stage tables, indexes, RPCs or policies exist with incompatible definitions, or if target grants differ from the migration assumptions. Inspect current student signup/login settings and CBE/Telebirr configuration.
7. Resolve the revocation exposure before applying: during the gap after item 7 and item 9 but before item 10, authenticated admins could call a destructive RPC directly through Supabase. Either prepare and review an unapplied-migration correction that avoids granting either destructive RPC, or establish an operator-verified DB/API isolation that prevents authenticated execution for the whole interval. A website maintenance page alone does not block direct PostgREST RPC calls. If neither control is available, stop; do not start migrations.

### Execution sequence

**Security correction applied to the local, unapplied migration files:** migrations 7 and 9 now install disabled revoke stubs in their own transaction. This closes the previously identified migration-commit gap; the initial preflight item describing a callable interval is superseded by this correction. Execute the listed files as they currently exist in the workspace and verify their contents before starting.

After the preflight gate and a separately approved supervised session, apply the seven unrecorded files in exact timestamp order, one at a time, checking success and recorded version after each:

1. `20261214000100_phase2_payments_and_entitlement_revocation.sql`
2. `20261217000100_admin_dashboard_foundation.sql`
3. `20261217000200_student_university_management.sql`
4. `20261217000250_permanent_nonrevocable_entitlements.sql` — immediately after item 3 and before app access is restored.
5. `20261217000300_payment_management_reporting.sql`
6. `20261217000400_payment_method_management.sql`
7. `20261217000500_educational_content_management.sql`

Keep app/API access isolated until both revocation function bodies and ACLs are verified after item 4. If a migration fails, stop the chain and preserve logs; do not mark it applied manually or continue past it. Use a reviewed forward correction rather than deleting data or rolling back payment/audit history.

### Post-migration verification before restoring access

- Require all 13 versions in the ledger and verify exact schema, function definitions/return signatures, `SECURITY DEFINER` search paths, grants, RLS policies, constraints/indexes, and private bucket policies.
- Verify both `admin_revoke_entitlement(uuid,text)` and `admin_revoke_student_access(uuid,text)` are non-mutating stubs and have no execute permission for `public`, `anon`, `authenticated`, or `service_role`; verify there are no overloads or direct app-role entitlement DELETE/UPDATE grants.
- Re-run university collision and payment/entitlement consistency queries. Confirm the six base versions remain in place and payment/review/audit/entitlement counts have not unexpectedly changed.
- Test on the controlled environment: student signup creates `student`; admin login rejected by Flutter login endpoint; both intended admins can use the website; CBE/Telebirr active/inactive handling; pending approval/rejection/needs-info/resubmission; latest receipt only; approved permanent access and protected premium content; free preview access; unpublished/archived file denial; university deactivation preserving existing profile; local bundled PDF and offline download path.
- Record all results and exceptions before reopening student/API traffic. Configure/activate payment methods before accepting new payment requests. Do not deploy or apply migrations as part of this review.

## Revocation prevention SQL prepared locally

The following changes are present in the two pending migrations, inside each migration's existing `BEGIN`/`COMMIT`. Function creation/replacement and privilege revocation commit atomically; no externally visible state has the old destructive body paired with a callable grant.

Migration 7, `20261214000100_phase2_payments_and_entitlement_revocation.sql`:

```sql
create or replace function public.admin_revoke_entitlement(p_student_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  raise exception using errcode = '55000', message = 'Permanent student access cannot be revoked';
end;
$$;
revoke all on function public.admin_revoke_entitlement(uuid, text)
  from public, anon, authenticated, service_role;
```

Migration 9, `20261217000200_student_university_management.sql`:

```sql
create or replace function public.admin_revoke_student_access(p_student_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;
  raise exception using errcode = '55000', message = 'Permanent student access cannot be revoked';
end;
$$;
revoke all on function public.admin_revoke_student_access(uuid, text)
  from public, anon, authenticated, service_role;
```

Migration 9's `GRANT EXECUTE` list deliberately excludes `admin_revoke_student_access`. Migration 10 retains the same stubs and revokes both signatures again. The function-level ACL blocks direct PostgREST RPC calls from `anon`/`authenticated`; role checks and the non-mutating error body ensure even a privileged direct function invocation cannot delete access. `student_entitlements` has no app-role INSERT/UPDATE/DELETE grants in migration 4 (authenticated receives SELECT only), and its RLS policy is SELECT-only. The admin API and UI also contain no revoke operation. The historical `entitlement_revocation_history` table and audit rows are not dropped or modified; the app can only read the history through admin policy.

Use this read-only catalog query during post-migration verification. The revoke RPC role-execute values and all entitlement table DML values should be `false`; `admin_review_payment` should remain executable by `authenticated` and retain its approval logic.

```sql
select p.oid::regprocedure as signature,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_execute,
       p.prosecdef as security_definer,
       p.proconfig as function_settings
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('admin_revoke_entitlement','admin_revoke_student_access','admin_review_payment')
order by p.proname, p.oid::regprocedure::text;

select has_table_privilege('authenticated','public.student_entitlements','INSERT') as auth_insert,
       has_table_privilege('authenticated','public.student_entitlements','UPDATE') as auth_update,
       has_table_privilege('authenticated','public.student_entitlements','DELETE') as auth_delete,
       has_table_privilege('authenticated','public.student_entitlements','TRUNCATE') as auth_truncate,
       has_table_privilege('service_role','public.student_entitlements','INSERT') as service_insert,
       has_table_privilege('service_role','public.student_entitlements','UPDATE') as service_update,
       has_table_privilege('service_role','public.student_entitlements','DELETE') as service_delete,
       has_table_privilege('service_role','public.student_entitlements','TRUNCATE') as service_truncate;
```

Also inspect `pg_get_functiondef` for each revoke signature and confirm it contains only the admin check and SQLSTATE `55000`; inspect `admin_review_payment` and the `expires_at` check constraint. `has_*_privilege` includes privileges inherited from `PUBLIC`.

These restrictions cover website administrators acting as `authenticated`, student/application roles, `anon`, and `service_role`. A Supabase project owner/database owner can always alter schema or data with owner-level privileges; that is outside application authorization and must be controlled through project-owner access governance.

Legitimate approval is independent of these stubs. The unchanged `admin_review_payment(uuid,text,text)` in migration 4 locks an eligible pending/needs-info payment, inserts `whole_platform` entitlement with `expires_at` constrained to NULL, handles uniqueness conflict, updates payment status, and writes payment-review and audit rows in one transaction. The stubs neither replace nor revoke this approval RPC. Rejection updates only the payment decision/history/audit and does not delete entitlements. The existing payment approval source test checks this path; run it with the focused suite below before a supervised session.

### Rollback of this correction

Do not restore the recovered destructive function bodies or their `GRANT EXECUTE` statements. A rollback of the application/schema must retain both disabled stubs and their revoked ACLs. If any later migration or catalog drift reintroduces a callable revoke routine, stop application access and apply a reviewed forward lock before proceeding. Preserve `entitlement_revocation_history`, payment requests, entitlements, payment review history, and audit logs. No rollback or database operation has been executed.

### Revised readiness after local SQL correction

The original migration-window blocker is resolved in the local pending SQL: both introduction migrations now commit only non-mutating stubs with execute revoked, and migration 10 remains defense in depth. This is a source-level finding; no target database behavior has been tested. A supervised migration review session is appropriate. Execution still requires the preflight gates: confirm the exact two admin identities, inspect complete catalog/grants for manually-created overloads or drift, record test data inventory without cleanup, and verify the target matches the six-migration prefix. No production change is authorized by this review.

## Other SQL conflicts, compatibility, and preflight corrections

- Stage 1 intentionally replaces the base dashboard overview function. Stage 3 replaces reporting/detail functions; Stage 4 replaces payment-method listings; Stage 5 replaces content list/file authorization helpers. These are same-signature replacements by design. Source inspection found no duplicate exact index definition; the Stage 5 free-preview partial index overlaps the general content-scope index but serves a distinct predicate.
- Stage 2 university uniqueness normalizes case and whitespace, not all Unicode normalization or visually confusable characters. The collision query above is mandatory before applying it.
- `admin_list_students_filtered()` and `admin_list_universities()` do not reject null page/page-size at the RPC boundary, though their API validates these inputs. Consider an additive correction if RPCs may be called outside that API.
- Stage 5 metadata save and access-tier update use separate RPC transactions; a tier failure may leave metadata saved. This is partial success, not an authorization bypass, but should be accepted or corrected before relying on atomic edits.
- Role checks verify `profiles.role='admin'`, not a two-address allowlist. Verify that exactly the two intended accounts hold the role in the target project.
- Payment method values are CBE and Telebirr; new submissions require an active configured method. The student app fetches active instructions from the backend. The current plan response uses `all-platform`; payment request rows do not persist the plan slug and the server fixes amount/currency to ETB 250. Entitlement scope is `whole_platform`; statuses are `pending`, `approved`, `rejected`, `needs_info`.
- Existing content gets `is_free_preview=false` by default, so remains premium unless explicitly marked preview. Existing student profiles, payment requests, payment history, current receipt references, bundled Flutter assets, and educational file objects are not intentionally deleted or rewritten by these additive changes.

## Rollback considerations

- Do not roll back 00250: restoring prior bodies/ACLs would permit revocation again. A rollback must preserve it or install an equivalent forward protection first.
- Keep `entitlement_revocation_history` and audit records. Do not roll back by deleting financial, entitlement, or audit rows.
- Apply Phase 2 then Stage 2 plus 00250 in one controlled maintenance window, with no application release exposing the historical revocation gap. If target migration history says Phase 2 already ran, reconcile exact definitions and migration ledger before proceeding; do not re-run blindly.
- Transactional DDL should roll back on a failed migration transaction, but that does not undo external Storage object operations or operational writes made after release. After administrators create/update data, prefer reviewed forward fixes or a validated backup restore plan. No rollback was executed or tested.

## Production verification still required

During the supervised session: reconcile full catalog/ACL state; verify exact intended admin accounts; inventory and classify existing test records without deleting them; inspect active payment methods and private bucket objects/policies; then apply and verify the seven pending migrations only after the revocation-window gate. Before any production opening, verify approval/rejection/needs-info, latest receipt replacement, permanent access with no expiry/revocation, free/premium/unpublished content, university deactivation, Flutter login denial for admins, student signup, remote refresh, and existing bundled/offline materials. The owner-reported zero-row consistency check found no historical restoration candidates, but re-run it after migration.

## Readiness decision

**Ready for a supervised migration review and preflight session; not yet cleared to execute migrations.** The owner-reported SQL Editor results establish an exact six-version applied prefix, zero normalized university collisions, and zero approved-payment/entitlement gaps. Before execution, the operator must verify the full catalog and record counts/classification, confirm the exact two admin profiles, and resolve the temporary callable-revocation window between pending migrations 7/9 and retirement migration 10. A website maintenance page alone is insufficient to block direct authenticated RPC calls. Keep known pagination and separate metadata/tier transaction limitations documented; they are not evidence of database corruption, but should be accepted or corrected before relying on those workflows. No migration was applied and no database data was independently inspected in this session.

## Current recommendation after revocation correction

Run `supabase/production_read_only_preflight.sql` through the Supabase Dashboard SQL Editor before selecting a migration execution window. It reports catalog and data state without mutation.

**Ready for a supervised migration review session; do not execute until the preflight gates pass.** The callable-revocation interval described in the earlier draft is resolved in the current local migration files: migrations 7 and 9 each install a non-mutating stub and revoke execute in the same transaction, and migration 10 repeats the lock. Execute only these amended local files. Remaining execution blockers are full target catalog/ACL and overload inspection, verifying the two intended admin profiles, and inventory/classification of any test data and storage objects. The owner authorized beginning the production deployment process; this preflight task does not apply migrations or alter production.
