import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

export function AdminModulePlaceholder({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <main className="admin-content">
      <div className="admin-page-heading">
        <p className="admin-eyebrow">Administration / {title}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      <section className="admin-placeholder-panel" aria-labelledby="module-status-title">
        <div className="admin-placeholder-icon"><Icon size={22} aria-hidden="true" /></div>
        <div className="admin-placeholder-copy">
          <p className="admin-status-label"><span className="admin-status-dot" /> In preparation</p>
          <h2 id="module-status-title">This section is not connected yet</h2>
          <p>
            No student records or transactions are displayed or changed here. This module will be
            enabled after its data access and workflows are designed and reviewed.
          </p>
        </div>
        <ShieldCheck className="admin-placeholder-shield" size={24} aria-hidden="true" />
      </section>

      <div className="admin-placeholder-footnote">
        <ArrowUpRight size={15} aria-hidden="true" />
        <span>Nothing in this placeholder performs an administrative action.</span>
      </div>
    </main>
  );
}
