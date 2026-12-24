import { requireAdmin } from "@/lib/auth/admin";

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
      <p className="admin-eyebrow">Administration / Administrator settings</p>
      <div className="admin-operations-heading">
        <div>
          <h1 id="administrator-settings-title">Administrator settings</h1>
          <p>Review your administrator account and the current access controls.</p>
        </div>
      </div>

      <section className="admin-operation-grid" aria-label="Administrator account settings">
        <article className="admin-operation-card">
          <h2>Signed-in account</h2>
          <dl className="admin-student-details-list">
            <div><dt>Name</dt><dd>{profile.full_name}</dd></div>
            <div><dt>Email</dt><dd>{profile.email}</dd></div>
            <div><dt>Website role</dt><dd>{profile.role}</dd></div>
          </dl>
        </article>
        <article className="admin-operation-card">
          <h2>Administrator access</h2>
          <p>Your account currently has administrator access to the website workspace.</p>
          <p>Administrator access is managed through the secured account provisioning process. This workspace does not provide controls to add administrators, change account roles, or alter student app access.</p>
        </article>
      </section>
    </main>
  );
}
