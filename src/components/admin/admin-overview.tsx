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
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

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
    detail: "Student tools are being prepared",
    icon: UsersRound,
  },
  {
    href: "/admin/payments",
    title: "Payment review",
    detail: "Payment workflows are not connected",
    icon: CreditCard,
  },
  {
    href: "/admin/universities",
    title: "University catalogue",
    detail: "Management controls are coming later",
    icon: BookOpen,
  },
];

export async function AdminOverview() {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("universities")
    .select("id", { count: "exact", head: true })
    .eq("active", true);

  const universityCount = error || count === null
    ? "—"
    : new Intl.NumberFormat("en").format(count);

  const metrics: Metric[] = [
    {
      label: "Active universities",
      value: universityCount,
      detail: error ? "Catalogue count is unavailable" : "In the registration catalogue",
      status: error ? "Unavailable" : "Live catalogue data",
      icon: Building2,
      tone: "green",
    },
    {
      label: "Total students",
      value: "—",
      detail: "Student-wide reporting is not available yet",
      status: "Not connected",
      icon: UsersRound,
      tone: "blue",
    },
    {
      label: "Pending payment requests",
      value: "—",
      detail: "Payment review is not implemented",
      status: "Not connected",
      icon: CreditCard,
      tone: "gold",
    },
    {
      label: "Students with permanent access",
      value: "—",
      detail: "An access entitlement model is not defined",
      status: "Not modeled",
      icon: ShieldCheck,
      tone: "burgundy",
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
          <div className="admin-empty-state" role="status">
            <span className="admin-empty-icon"><CircleDashed size={21} aria-hidden="true" /></span>
            <div>
              <strong>Activity feed not connected</strong>
              <p>Audit events will appear here after the audit schema and trusted event recording are available.</p>
            </div>
          </div>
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
          Only the active university catalogue is counted here. Student, payment, access, and activity
          data will be added when their secure data sources and workflows are ready.
        </p>
      </aside>
    </main>
  );
}
