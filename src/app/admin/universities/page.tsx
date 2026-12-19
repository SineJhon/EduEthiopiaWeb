import { requireAdmin } from "@/lib/auth/admin";
import { connection } from "next/server";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
import { UniversityManagement } from "@/components/admin/university-management";
type UniversityResult = { total: number; page: number; page_size: number; items: { id: string; name: string; active: boolean; created_at: string; student_count: number }[] };
export default async function UniversitiesPage() {
  await connection();
  const admin = await requireAdmin();
  const { data, error } = await platformRpc(admin.supabase).rpc("admin_list_universities", { p_page: 1, p_page_size: 25, p_search: null });
  if (error) throw new Error("University list is temporarily unavailable.");
  return <UniversityManagement initial={rpcObject(data) as unknown as UniversityResult} />;
}
