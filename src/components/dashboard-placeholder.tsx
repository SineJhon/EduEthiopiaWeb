import Link from "next/link";

type DashboardPlaceholderProps = { kind: "student" | "admin" };

export function DashboardPlaceholder({ kind }: DashboardPlaceholderProps) {
  const admin = kind === "admin";
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-12 sm:px-8 sm:py-16">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">{admin ? "Administration" : "Student space"}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">{admin ? "Admin dashboard" : "Your learning dashboard"}</h1>
        <p className="mt-5 text-base leading-7 text-muted">This route is a structural placeholder for the next phase. {admin ? "Admin tools and permission checks are not implemented." : "Your courses, progress and access information are not connected yet."}</p>
      </div>
      <section className="mt-10 rounded-2xl border border-line bg-white p-6 shadow-soft sm:p-8" aria-labelledby="placeholder-heading">
        <h2 id="placeholder-heading" className="font-display text-xl font-semibold text-ink">Foundation only</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">No account session, payment workflow or dashboard data is active in this phase. The Flask application remains unchanged and is still the current implementation.</p>
        <Link className="mt-6 inline-flex rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800" href="/">Return to homepage</Link>
      </section>
    </main>
  );
}