import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const root = new URL("../../", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

test("payment directory validates filters and uses bounded database pagination", async () => {
 const api=await source("src/app/api/admin/requests/route.ts"), sql=await source("supabase/migrations/20261217000300_payment_management_reporting.sql");
 assert.match(api,/apiActor\(request,\s*"admin"\)/); assert.match(api,/admin_list_payment_requests_filtered/);
 for(const key of ["method","from","to","sort"]) assert.match(api,new RegExp(`query\\.get\\("${key}"\\)`));
 assert.match(sql,/p_page_size not between 1 and 50/); assert.match(sql,/offset \(\(s\.pg-1\)\*p_page_size\)/);
 assert.match(sql,/date_desc[\s\S]*date_asc[\s\S]*amount_desc[\s\S]*amount_asc/);
});

test("payment decisions lock requests and atomically preserve review, entitlement and audit", async()=>{
 const sql=await source("supabase/migrations/20261210000100_platform_operations.sql");
 const fn=sql.slice(sql.indexOf("create or replace function public.admin_review_payment"),sql.indexOf("revoke all on function public.admin_review_payment"));
 assert.match(fn,/auth\.uid\(\)[\s\S]*role='admin'/); assert.match(fn,/for update/i); assert.match(fn,/payment\.status not in \('pending','needs_info'\)/);
 assert.match(fn,/p_action<>'approve'[\s\S]*char_length\(btrim\(p_reason\)\)<3/);
 assert.match(fn,/insert into public\.student_entitlements[\s\S]*values\(payment\.profile_id,'whole_platform'[\s\S]*on conflict\(profile_id,scope\) do nothing/);
 assert.match(fn,/insert into public\.payment_review_history/); assert.match(fn,/insert into public\.admin_audit_logs/);
});

test("revenue excludes pending and rejected payments and retains revoked access history", async()=>{
 const sql=await source("supabase/migrations/20261217000300_payment_management_reporting.sql");
 assert.match(sql,/sum\(r\.amount\),0\) from public\.payment_requests r where r\.status='approved' and r\.currency='ETB'/);
 assert.match(sql,/r\.status in \('pending','needs_info'\)/); assert.match(sql,/r\.status='rejected'/);
 assert.match(sql,/entitlement\.revoked/); assert.match(sql,/revocation_history/);
});

test("receipt endpoint authorizes administrators and signs a private short-lived URL", async()=>{
 const route=await source("src/app/api/admin/requests/[rid]/receipt/route.ts");
 assert.match(route,/apiActor\(request,\s*"admin"\)/); assert.match(route,/createSignedUrl\(path,\s*60\)/); assert.match(route,/payment-receipts/);
});

test("Flutter compatible plan and resubmission status remain canonical", async()=>{
 const plans=await source("src/app/api/plans/route.ts"), migration=await source("supabase/migrations/20261210000100_platform_operations.sql");
 assert.match(plans,/slug: "all-platform"/); assert.match(migration,/status in \('pending','approved','rejected','needs_info'\)/);
 assert.match(migration,/student_resubmit_payment[\s\S]*status='pending'/); assert.match(migration,/actor,'resubmitted'/);
});

test("receipt resubmission uploads before changing the latest reference and safely cleans up the old file", async()=>{
 const route=await source("src/app/api/payment-requests/[rid]/resubmit/route.ts");
 const upload=route.indexOf(".storage.from(\"payment-receipts\").upload");
 const replace=route.indexOf("student_resubmit_payment");
 const cleanup=route.indexOf(".storage.from(\"payment-receipts\").remove([oldReceiptPath])");
 assert.ok(upload >= 0 && upload < replace && replace < cleanup);
 assert.match(route,/apiActor\(request, "student"\)/);
 assert.match(route,/\.eq\("profile_id", actor\.userId\)/);
 assert.match(route,/current\.status !== "needs_info"/);
 assert.match(route,/cleanupError\) console\.error/);
 assert.doesNotMatch(route,/Response\.json\(rpcObject\(data\)/);
 assert.match(route,/Response\.json\(\{ id: result\.id, status: result\.status \}/);
 assert.match(route,/typeof result\.old_receipt_path === "string" \? result\.old_receipt_path : current\.receipt_path/);
});

test("recovered Phase 2 migration keeps receipt and revocation history while later policy retires revocation",async()=>{
 const phase2=await source("supabase/migrations/20261214000100_phase2_payments_and_entitlement_revocation.sql");
 const policy=await source("supabase/migrations/20261217000250_permanent_nonrevocable_entitlements.sql");
 assert.match(phase2,/create table if not exists public\.entitlement_revocation_history/);
 assert.match(phase2,/create or replace function public\.admin_revoke_entitlement/);
 const phase2Revoke=phase2.slice(phase2.indexOf("function public.admin_revoke_entitlement"),phase2.indexOf("create or replace function public.student_submit_payment"));
 assert.match(phase2Revoke,/raise exception using errcode='55000'/);
 assert.doesNotMatch(phase2Revoke,/delete from public\.student_entitlements|insert into public\.(entitlement_revocation_history|admin_audit_logs)/i);
 assert.match(phase2,/revoke all on function public\.admin_revoke_entitlement\(uuid,text\) from public,anon,authenticated,service_role/);
 assert.doesNotMatch(phase2,/grant execute on function public\.admin_revoke_entitlement\(uuid,text\)/);
 assert.match(phase2,/create or replace function public\.student_submit_payment/);
 assert.match(phase2,/create or replace function public\.student_resubmit_payment/);
 assert.match(phase2,/old_receipt_path/);
 assert.match(policy,/create or replace function public\.admin_revoke_entitlement/);
 assert.match(policy,/raise exception using errcode='55000'/);
 assert.doesNotMatch(policy,/delete from public\.(student_entitlements|entitlement_revocation_history)/i);
 const review=await source("supabase/migrations/20261210000100_platform_operations.sql");
 const approval=review.slice(review.indexOf("create or replace function public.admin_review_payment"),review.indexOf("revoke all on function public.admin_review_payment"));
 assert.match(approval,/insert into public\.student_entitlements/);
 assert.match(approval,/values\(payment\.profile_id,'whole_platform',payment\.id,actor\)/);
 assert.match(review,/expires_at timestamptz check \(expires_at is null\)/); // Every grant is permanent by table constraint.
 assert.match(approval,/insert into public\.payment_review_history/);
 assert.match(approval,/insert into public\.admin_audit_logs/);
 assert.doesNotMatch(approval,/delete from public\.student_entitlements/i);
});

test("payment account management uses the existing two methods and audited ordered fields", async()=>{
 const sql=await source("supabase/migrations/20261217000400_payment_method_management.sql");
 const schema=await source("supabase/migrations/20261210000100_platform_operations.sql");
 const route=await source("src/app/api/admin/config/route.ts");
 assert.match(sql,/add column display_order integer/); assert.match(sql,/add column additional_info text/);
 assert.match(sql,/payment_methods_display_order_check/); assert.match(sql,/payment_methods_additional_info_check/);
 assert.match(sql,/p_method not in \('CBE','Telebirr'\)/); assert.match(sql,/payment_method\.updated/);
 assert.match(sql,/order by display_order,method/); assert.match(route,/apiActor\(request, "admin"\)/);
 assert.match(route,/admin_save_payment_method_details/); assert.match(route,/displayOrder/);
 assert.match(sql,/where active/);
 assert.match(schema,/method text primary key check \(method in \('CBE', 'Telebirr'\)\)/);
 assert.match(sql,/security definer set search_path = ''/);
 assert.match(sql,/auth\.uid\(\)[\s\S]*p\.role='admin'/);
});

test("student paywall filters to configured active methods and preserves the legacy API fields", async()=>{
 const plans=await source("src/app/api/plans/route.ts"), flutter=await readFile(new URL("../../../eduethiopia/lib/features/access/access_lock_ui.dart",import.meta.url),"utf8");
 assert.match(plans,/payment_methods/); assert.match(plans,/cbe_instructions/); assert.match(plans,/telebirr_instructions/);
 assert.match(flutter,/response\['payment_methods'\]/); assert.match(flutter,/availableMethods/);
 assert.match(flutter,/No payment methods are currently available/);
});
