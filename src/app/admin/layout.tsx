import { redirect } from "next/navigation";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import "./admin-layout.css";

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let admin: Awaited<ReturnType<typeof requireAdmin>>;

  try {
    admin = await requireAdmin();
  } catch (error) {
    if (!(error instanceof AdminAuthorizationError)) throw error;
    if (error.code === "unauthenticated") redirect("/login?next=%2Fadmin");
    if (error.code === "forbidden") redirect("/login?error=admin_required");
    throw new Error("Admin authorization is temporarily unavailable.");
  }

  const { data: profile, error } = await admin.supabase
    .from("profiles")
    .select("full_name,email")
    .eq("id", admin.userId)
    .maybeSingle();

  if (error || !profile) {
    throw new Error("The administrator profile is temporarily unavailable.");
  }

  return (
    <div className="admin-shell">
      <AdminNavigation displayName={profile.full_name} email={profile.email}>
        {children}
      </AdminNavigation>
    </div>
  );
}
