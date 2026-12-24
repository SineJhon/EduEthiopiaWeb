import Link from "next/link";
import {
  ArrowUpRight, BookMarked, Building2, CircleDashed, Clock3, CreditCard, ShieldCheck, UsersRound,
} from "lucide-react";
import type { createClient } from "@/lib/supabase/server";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

type Row = Record<string, unknown>;
type Metric = { label: string; value: string; detail: string; icon: typeof Building2; tone: string };

function list(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((item): item is Row => !!item && typeof item === "object" && !Array.isArray(item)) : [];
}

function number(value: unknown) {
  return typeof value === "number" ? new Intl.NumberFormat("en").format(value) : "—";
}

function Table({ title, href, columns, rows, empty }: { title: string; href: string; columns: string[]; rows: Row[]; empty: string }) {
  return <section className="admin-panel" aria-label={title}>
    <div className="admin-panel-heading">
      <h2>{title}</h2>
      <Link href={href} className="admin-panel-expand" aria-label={`View full ${title.toLowerCase()}`} title={`Go to ${title}`}>
        <ArrowUpRight size={15} strokeWidth={2.25} aria-hidden="true"/>
      </Link>
    </div>
    {rows.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${String(row.id ?? row.target_id ?? "row")}-${index}`}>{Object.keys(row).filter((key) => key !== "id").slice(0, columns.length).map((key) => <td key={key}>{String(row[key] ?? "—")}</td>)}</tr>)}</tbody></table></div> : <div className="admin-empty-state" role="status"><CircleDashed size={18} aria-hidden="true"/><span>{empty}</span></div>}
  </section>;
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
    { label: "Total students", value: number(overview.total_students), detail: "Registered student profiles", icon: UsersRound, tone: "green" },
    { label: "With full access", value: number(overview.students_with_permanent_access), detail: "Permanent platform entitlement", icon: ShieldCheck, tone: "blue" },
    { label: "Without full access", value: number(overview.students_without_permanent_access), detail: "Students without entitlement", icon: UsersRound, tone: "gold" },
    { label: "Pending payments", value: number(overview.pending_payment_requests), detail: "Awaiting review", icon: Clock3, tone: "gold" },
    { label: "Approved payments", value: number(overview.approved_payments), detail: "Valid approved requests", icon: CreditCard, tone: "green" },
    { label: "Rejected payments", value: number(overview.rejected_payments), detail: "Requests declined", icon: CreditCard, tone: "burgundy" },
    { label: "Confirmed revenue", value: typeof overview.confirmed_revenue === "number" ? `${number(overview.confirmed_revenue)} ${String(overview.revenue_currency ?? "ETB")}` : "—", detail: "Approved payments only", icon: CreditCard, tone: "green" },
    { label: "Published content", value: number(overview.published_educational_materials), detail: "Published learning materials", icon: BookMarked, tone: "blue" },
  ];
  const registrations = list(overview.recent_registrations);
  const payments = list(overview.recent_payments);
  const admins = list(overview.recent_activity);
  const universities = list(overview.students_by_university);

  return <main className="admin-content admin-overview" aria-labelledby="admin-overview-title">
    <section className="admin-overview-intro"><div><p className="admin-eyebrow">Administration / Overview</p><h1 id="admin-overview-title">Platform overview</h1><p>Live operational statistics and recent platform activity.</p></div><span className="admin-period-note"><Building2 size={15} aria-hidden="true"/> Supabase reporting</span></section>
    <section aria-labelledby="platform-metrics-title"><div className="admin-section-heading"><div><p className="admin-section-kicker">Platform snapshot</p><h2 id="platform-metrics-title">Key indicators</h2></div><span className="admin-period-note">Current totals</span></div><div className="admin-stat-grid">{metrics.map(({ icon: Icon, ...metric }) => <article className="admin-stat-card" key={metric.label}><span className={`admin-stat-icon admin-stat-icon-${metric.tone}`}><Icon size={20} aria-hidden="true"/></span><p className="admin-stat-label">{metric.label}</p><p className="admin-stat-value">{metric.value}</p><p className="admin-stat-detail">{metric.detail}</p></article>)}</div></section>
    {error && <p className="admin-overview-error" role="status">Dashboard reporting is unavailable. Please refresh later.</p>}
    <section className="admin-activity-section" aria-labelledby="platform-activity-title">
      <div className="admin-section-heading">
        <div>
          <p className="admin-section-kicker">Recent updates</p>
          <h2 id="platform-activity-title">Platform activity</h2>
        </div>
        <span className="admin-period-note">Latest records</span>
      </div>
      <div className="admin-overview-tables">
        <Table title="Students by university" href="/admin/universities" columns={["University", "Students"]} rows={universities} empty="No university registration data yet."/>
        <Table title="Recent student registrations" href="/admin/students" columns={["Student", "Email", "University", "Registered"]} rows={registrations} empty="No recent registrations."/>
        <Table title="Recent payment activity" href="/admin/payments" columns={["Student", "Status", "Amount", "Date"]} rows={payments} empty="No recent payment activity."/>
        <Table title="Recent administrator actions" href="/admin/audit-logs" columns={["Action", "Administrator", "Record", "Time"]} rows={admins} empty="No administrator actions recorded yet."/>
      </div>
    </section>
  </main>;
}
