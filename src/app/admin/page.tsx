import { redirect } from "next/navigation";
import { AdminOverview } from "@/components/admin/admin-overview";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";

export default async function AdminPage() {
  // connection() is handled by AdminLayout's AdminWorkspace inside <Suspense>.
  // Do not call it here to avoid blocking prerendering outside Suspense.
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
