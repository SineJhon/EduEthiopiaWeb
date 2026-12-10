import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  CircleDashed,
  Clock3,
  CreditCard,
  ShieldCheck,
  UsersRound,
  BookMarked,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

type Metric = {
  label: string;
  value: string;
  detail: string;
  status: string;
  icon: typeof Building2;
  tone: "green" | "blue" | "gold" | "burgundy";
};

function MetricCard({ metric }: { metric: Metric }) {
  const Icon = metric.icon;

  return (
    <article className="admin-stat-card">
      <div className={"admin-stat-icon admin-stat-icon-" + metric.tone}>
        <Icon size={20} aria-hidden="true" />
      </div>
      <p className="admin-stat-label">{metric.label}</p>
      <p className="admin-stat-value">{metric.value}</p>
      <p className="admin-stat-detail">{metric.detail}</p>
      <span className={"admin-stat-status admin-stat-status-" + metric.tone}>
        {metric.status}
      </span>
    </article>
  );
}

const quickLinks = [
  {
    href: "/admin/students",
    title: "Student directory",
    detail: "Browse and review student profiles",
    icon: UsersRound,
  },
  {
    href: "/admin/payments",
    title: "Payment review",
    detail: "Review pending manual payments",
    icon: CreditCard,
  },
  {
    href: "/admin/content",
    title: "Educational content",
    detail: "Manage and publish learning materials",
    icon: BookOpen,
  },
];

export async function AdminOverview() {
  const supabase = await createClient();
  const { data, error } = await platformRpc(supabase).rpc("admin_dashboard_overview", {});
  const overview = error ? {} : rpcObject(data);
  const count = (key: string) => typeof overview[key] === "number" ? new Intl.NumberFormat("en").format(overview[key] as number) : "—";
  const recentActivity = Array.isArray(overview.recent_activity) ? overview.recent_activity as Record<string, unknown>[] : [];

  const metrics: Metric[] = [
    {
      label: "Active universities",
      value: count("active_universities"),
      detail: error ? "Catalogue count is unavailable" : "In the registration catalogue",
      status: error ? "Unavailable" : "Live catalogue data",
      icon: Building2,
      tone: "green",
    },
    {
      label: "Total students",
      value: count("total_students"),
      detail: error ? "Student count is unavailable" : "Registered student profiles",
      status: error ? "Unavailable" : "Live data",
      icon: UsersRound,
      tone: "blue",
    },
    {
      label: "Pending payment requests",
      value: count("pending_payment_requests"),
      detail: error ? "Payment count is unavailable" : "Awaiting administrator review",
      status: error ? "Unavailable" : "Live data",
      icon: CreditCard,
      tone: "gold",
    },
    {
      label: "Students with permanent access",
      value: count("students_with_permanent_access"),
      detail: error ? "Access count is unavailable" : "Permanent platform entitlements",
      status: error ? "Unavailable" : "Live data",
      icon: ShieldCheck,
      tone: "burgundy",
    },
    {
      label: "Approved payments",
      value: count("approved_payments"),
      detail: error ? "Payment total is unavailable" : "Approved payment requests",
      status: error ? "Unavailable" : "Live data",
      icon: CreditCard,
      tone: "green",
    },
    {
      label: "Published learning materials",
      value: count("published_educational_materials"),
      detail: error ? "Content total is unavailable" : "Visible to eligible students",
      status: error ? "Unavailable" : "Live data",
      icon: BookMarked,
      tone: "blue",
    },
  ];

  return (
    <main className="admin-content admin-overview" aria-labelledby="admin-overview-title">
      <section className="admin-overview-intro">
        <div>
          <p className="admin-eyebrow">Administration / Overview</p>
          <h1 id="admin-overview-title">Platform overview</h1>
          <p>
            A clear view of the tools currently connected to the EduEthiopia platform.
          </p>
        </div>
        <div className="admin-access-badge">
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>Administrator access active</span>
        </div>
      </section>

      <section aria-labelledby="platform-metrics-title">
        <div className="admin-section-heading">
          <div>
            <p className="admin-section-kicker">Platform snapshot</p>
            <h2 id="platform-metrics-title">Key indicators</h2>
          </div>
          <span className="admin-period-note"><Clock3 size={14} aria-hidden="true" /> Current catalogue data</span>
        </div>
        <div className="admin-stat-grid">
          {metrics.map((metric) => <MetricCard key={metric.label} metric={metric} />)}
        </div>
      </section>

      <div className="admin-overview-panels">
        <section className="admin-panel" aria-labelledby="admin-activity-title">
          <div className="admin-panel-heading">
            <div className="admin-panel-title-icon"><Clock3 size={18} aria-hidden="true" /></div>
            <div>
              <p className="admin-section-kicker">Audit trail</p>
              <h2 id="admin-activity-title">Recent administrative activity</h2>
            </div>
          </div>
          {recentActivity.length ? <ul className="admin-activity-list">{recentActivity.map((item, index) => <li key={`${String(item.target_id)}-${index}`}><strong>{String(item.action ?? "Activity")}</strong><span>{String(item.actor_email ?? "Administrator")} · {String(item.target_type ?? "record")}</span><time>{item.occurred_at ? new Date(String(item.occurred_at)).toLocaleString() : ""}</time></li>)}</ul> : <div className="admin-empty-state" role="status">
            <span className="admin-empty-icon"><CircleDashed size={21} aria-hidden="true" /></span>
            <div>
              <strong>No administrative activity yet</strong>
              <p>Payment and content changes will be recorded here when they occur.</p>
            </div>
          </div>}
        </section>

        <section className="admin-panel admin-quick-panel" aria-labelledby="admin-quick-actions-title">
          <div className="admin-panel-heading">
            <div className="admin-panel-title-icon"><ArrowRight size={18} aria-hidden="true" /></div>
            <div>
              <p className="admin-section-kicker">Navigation</p>
              <h2 id="admin-quick-actions-title">Quick access</h2>
            </div>
          </div>
          <ul className="admin-quick-list">
            {quickLinks.map(({ href, title, detail, icon: Icon }) => (
              <li key={href}>
                <Link href={href} prefetch={false} className="admin-quick-link">
                  <span className="admin-quick-icon"><Icon size={18} aria-hidden="true" /></span>
                  <span className="admin-quick-copy">
                    <strong>{title}</strong>
                    <span>{detail}</span>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside className="admin-overview-note" aria-label="Dashboard data status">
        <ShieldCheck size={19} aria-hidden="true" />
        <p>
          {error ? "Some reporting data is currently unavailable." : "Dashboard counts come from the protected database reporting function. Review payment totals, educational material and activity in their dedicated modules."}
        </p>
      </aside>
    </main>
  );
}
