import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminOverview } from "@/components/admin/admin-overview";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";

export default async function AdminPage() {
  await connection();

  let admin: Awaited<ReturnType<typeof requireAdmin>>;
  try {
    admin = await requireAdmin();
  } catch (error) {
    if (!(error instanceof AdminAuthorizationError)) throw error;
    if (error.code === "unauthenticated") redirect("/login?next=%2Fadmin");
    if (error.code === "forbidden") redirect("/login?error=admin_required");
    throw new Error("Admin authorization is temporarily unavailable.");
  }

  return <AdminOverview supabase={admin.supabase} />;
}
