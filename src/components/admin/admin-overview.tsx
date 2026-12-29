import {
  BookMarked, Building2, Clock3, CreditCard, ShieldCheck, UsersRound,
} from "lucide-react";
import type { createClient } from "@/lib/supabase/server";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

type Metric = { label: string; value: string; icon: typeof Building2; tone: string };

function number(value: unknown) {
  return typeof value === "number" ? new Intl.NumberFormat("en").format(value) : "—";
}

export async function AdminOverview({
  supabase,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
}) {
  const { data, error } = await platformRpc(supabase).rpc("admin_dashboard_overview", {});
  let overview: Record<string, unknown> = {};
  if (!error) {
    try { overview = rpcObject(data); } catch { /* Keep the dashboard usable when reporting returns malformed data. */ }
  }
  const metrics: Metric[] = [
    { label: "Total students", value: number(overview.total_students), icon: UsersRound, tone: "green" },
    { label: "With full access", value: number(overview.students_with_permanent_access), icon: ShieldCheck, tone: "blue" },
    { label: "Without full access", value: number(overview.students_without_permanent_access), icon: UsersRound, tone: "gold" },
    { label: "Pending payments", value: number(overview.pending_payment_requests), icon: Clock3, tone: "gold" },
    { label: "Approved payments", value: number(overview.approved_payments), icon: CreditCard, tone: "green" },
    { label: "Rejected payments", value: number(overview.rejected_payments), icon: CreditCard, tone: "burgundy" },
    { label: "Confirmed revenue", value: typeof overview.confirmed_revenue === "number" ? `${number(overview.confirmed_revenue)} ${String(overview.revenue_currency ?? "ETB")}` : "—", icon: CreditCard, tone: "green" },
    { label: "Published content", value: number(overview.published_educational_materials), icon: BookMarked, tone: "blue" },
  ];

  return <main className="admin-content admin-overview" aria-labelledby="admin-overview-title">
    <section className="admin-overview-intro"><div><p className="admin-eyebrow">Administration / Overview</p><h1 id="admin-overview-title">Platform overview</h1></div></section>
    <section aria-labelledby="platform-metrics-title"><div className="admin-section-heading"><div><p className="admin-section-kicker">Platform snapshot</p><h2 id="platform-metrics-title">Key indicators</h2></div></div><div className="admin-stat-grid">{metrics.map(({ icon: Icon, ...metric }) => <article className="admin-stat-card" key={metric.label}><span className={`admin-stat-icon admin-stat-icon-${metric.tone}`}><Icon size={20} aria-hidden="true"/></span><p className="admin-stat-label">{metric.label}</p><p className="admin-stat-value">{metric.value}</p></article>)}</div></section>
    {error && <p className="admin-overview-error" role="status">Dashboard reporting is unavailable. Please refresh later.</p>}
  </main>;
}
