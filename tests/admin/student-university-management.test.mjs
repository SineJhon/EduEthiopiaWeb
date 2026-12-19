import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
async function source(path) { return readFile(new URL(path, root), "utf8"); }

test("student management migration protects every RPC and keeps history auditable", async () => {
  const sql = await source("supabase/migrations/20261217000200_student_university_management.sql");
  const baseSchema = await source("supabase/migrations/20261210000100_platform_operations.sql");
  for (const fn of ["admin_list_students_filtered", "admin_student_management_detail", "admin_update_student_profile", "admin_list_universities", "admin_save_university", "admin_set_university_active", "admin_revoke_student_access"]) {
    const definition = sql.slice(sql.indexOf(`function public.${fn}`));
    assert.match(definition, /security definer/i, `${fn} is privileged`);
    assert.match(definition, /auth\.uid\(\)[\s\S]*?role\s*=\s*'admin'/i, `${fn} checks the caller role`);
  }
  assert.match(sql, /universities_normalized_name_unique/);
  assert.match(sql, /\[\[:space:\]\]\+/);
  assert.match(baseSchema, /student_entitlements[\s\S]*?on delete restrict/i);
  const revokeStart = sql.indexOf("function public.admin_revoke_student_access");
  const revokeEnd = sql.indexOf("revoke all on function", revokeStart);
  const revokeStub = sql.slice(revokeStart, revokeEnd);
  assert.match(revokeStub, /raise exception using\s+errcode\s*=\s*'55000'/i);
  assert.doesNotMatch(revokeStub, /delete from public\.student_entitlements|insert into public\.admin_audit_logs/i);
  assert.match(sql, /revoke all on function[^;]*admin_revoke_student_access\(uuid,\s*text\)[\s\S]*?from public,\s*anon,\s*authenticated,\s*service_role/i);
  const grantedFunctions = sql.slice(sql.indexOf("grant execute on function"), sql.indexOf("to authenticated;"));
  assert.doesNotMatch(grantedFunctions, /admin_revoke_student_access/);
  assert.match(sql, /student\.profile_updated/);
  assert.match(sql, /university\.status_changed/);
  const retirement = await source("supabase/migrations/20261217000250_permanent_nonrevocable_entitlements.sql");
  assert.match(retirement, /create or replace function public\.admin_revoke_student_access/);
  assert.match(retirement, /create or replace function public\.admin_revoke_entitlement/);
  assert.match(retirement, /raise exception using\s+errcode\s*=\s*'55000'/i);
  assert.match(retirement, /revoke all on function\s+public\.admin_revoke_student_access\(uuid,\s*text\)\s+from public,\s*anon,\s*authenticated,\s*service_role/i);
  assert.match(retirement, /revoke all on function\s+public\.admin_revoke_entitlement\(uuid,\s*text\)\s+from public,\s*anon,\s*authenticated,\s*service_role/i);
  assert.doesNotMatch(retirement, /delete from public\.student_entitlements/i);
  assert.doesNotMatch(retirement, /delete from public\.entitlement_revocation_history/i);
});

test("student and university routes require admin actors and constrain mutations", async () => {
  const students = await source("src/app/api/admin/students/route.ts");
  const studentDetail = await source("src/app/api/admin/students/[id]/route.ts");
  const universities = await source("src/app/api/admin/universities/route.ts");
  for (const route of [students, studentDetail, universities]) assert.match(route, /apiActor\(request,\s*"admin"\)/);
  assert.match(students, /admin_update_student_profile/);
  assert.doesNotMatch(students, /role\s*:/);
  assert.doesNotMatch(studentDetail, /admin_revoke_student_access|export async function POST/);
  const detailUi = await source("src/components/admin/student-management-detail.tsx");
  const accessUi = await source("src/components/admin/admin-operations.tsx");
  assert.doesNotMatch(detailUi, /Revoke access|admin_revoke_student_access/);
  assert.doesNotMatch(accessUi, /Revoke access|admin_revoke_student_access|revokeAccess/);
  assert.match(universities, /admin_save_university/);
  assert.match(universities, /admin_set_university_active/);
  assert.match(universities, /body\.confirm\s*!==\s*true/);
});

test("directory uses server-side pagination and exposes management filters", async () => {
  const migration = await source("supabase/migrations/20261217000200_student_university_management.sql");
  const page = await source("src/app/admin/students/page.tsx");
  const component = await source("src/components/admin/student-directory.tsx");
  assert.match(migration, /p_page_size not between 1 and 50/);
  assert.match(migration.replace(/\s+/g, " "), /offset \(\(s\.pg - 1\) \* p_page_size\)/);
  for (const key of ["from", "to", "access", "payment"]) assert.match(page, new RegExp(`params\\.${key}`));
  for (const label of ["Registered from", "Registered to", "Full access", "Latest payment"]) assert.ok(component.includes(label));
});

test("student profile API retains only the current inactive university", async () => {
  const route = await source("src/app/api/profile/route.ts");
  assert.match(route, /apiActor\(request, "student"\)/);
  assert.match(route, /!row\.active && row\.id !== actor\.universityId/);
  assert.match(route, /update\(\{ full_name: name \}\)/);
  assert.doesNotMatch(route, /update\(\{[^}]*role:/s);
});
