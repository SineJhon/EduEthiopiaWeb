import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
import { StudentManagementDetail } from "@/components/admin/student-management-detail";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function StudentDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, admin] = await Promise.all([params, requireAdmin()]);
  if (!UUID.test(id)) notFound();

  const studentResult = await platformRpc(admin.supabase).rpc("admin_student_management_detail", {
    p_student_id: id,
  });

  if (studentResult.error) throw new Error("Student details are temporarily unavailable.");
  if (!studentResult.data) notFound();

  return <StudentManagementDetail student={rpcObject(studentResult.data)} />;
}
