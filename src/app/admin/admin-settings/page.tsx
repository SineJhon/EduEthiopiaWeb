import { requireAdmin } from "@/lib/auth/admin";
import { AdminPasswordButton } from "@/components/admin/admin-password-form";

export default async function AdministratorSettingsPage() {
  // connection() is handled by AdminLayout's AdminWorkspace inside <Suspense>.
  const admin = await requireAdmin();
  const { data: profile, error: profileError } = await admin.supabase
    .from("profiles")
    .select("full_name,email,role")
    .eq("id", admin.userId)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error("Administrator settings are temporarily unavailable.");
  }

  return (
    <main className="admin-content admin-operations" aria-labelledby="administrator-settings-title">
      <div className="admin-operations-heading">
        <div>
          <p className="admin-eyebrow">Administration / Administrator settings</p>
          <h1 id="administrator-settings-title">Administrator settings</h1>
          <p>Review your administrator account and manage your password.</p>
        </div>
        <AdminPasswordButton />
      </div>

      <section aria-label="Administrator account settings">
        <article className="admin-operation-card">
          <h2>Signed-in account</h2>
          <dl className="admin-student-details-list">
            <div><dt>Name</dt><dd>{profile.full_name}</dd></div>
            <div><dt>Email</dt><dd>{profile.email}</dd></div>
            <div><dt>Website role</dt><dd>{profile.role}</dd></div>
          </dl>
        </article>
      </section>
    </main>
  );
}
