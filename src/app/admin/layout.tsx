import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import "./admin-layout.css";

// Admin pages require authentication and use Supabase auth which reads
// the current time internally. Mark the entire admin section as dynamic
// so Next.js never attempts to statically prerender it.
export const dynamic = "force-dynamic";

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<AdminRouteLoading />}>
      <AdminWorkspace>{children}</AdminWorkspace>
    </Suspense>
  );
}

async function AdminWorkspace({ children }: { children: ReactNode }) {
  // Auth claims and Supabase Auth read the current time. Keep this request-bound
  // workspace behind Suspense so Cache Components never evaluate it while prerendering.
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

function AdminRouteLoading() {
  return (
    <div className="admin-shell" aria-busy="true" aria-label="Loading administration workspace">
      <div className="admin-frame">
        <main className="admin-content">
          <p className="admin-eyebrow">Administration</p>
          <div className="admin-student-skeleton-heading" aria-hidden="true" />
          <div className="admin-student-skeleton-panel" aria-hidden="true">
            <div className="admin-student-skeleton-filters"><span /><span /><span /></div>
            <div className="admin-student-skeleton-table-head"><span /><span /><span /><span /></div>
            <div className="admin-student-skeleton-row"><span /><span /><span /><span /></div>
            <div className="admin-student-skeleton-row"><span /><span /><span /><span /></div>
            <div className="admin-student-skeleton-row"><span /><span /><span /><span /></div>
          </div>
          <p className="admin-visually-hidden" role="status">Loading administration workspace</p>
        </main>
      </div>
    </div>
  );
}
