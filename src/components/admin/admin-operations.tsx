"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowUpRight, CircleDashed, Pencil, Search, X } from "lucide-react";
import { AdminToastStack } from "@/components/admin/admin-toast";
import { DateSelector } from "@/components/admin/date-selector";

function PaymentMethodLogo({ method }: { method: string }) {
  const isCbe = method === "CBE";
  return (
    <span className="admin-method-logo" aria-hidden="true">
      <Image
        src={isCbe ? "/cbe_logo.png" : "/telebirr_Logo.png"}
        alt={isCbe ? "CBE" : "Telebirr"}
        width={32}
        height={32}
      />
    </span>
  );
}

type RecordItem = Record<string, unknown>;
type Section = "payments" | "access" | "content" | "audit-logs" | "settings";

const titles: Record<Section, string> = {
  payments: "Payment review", access: "Permanent access", content: "Educational content",
  "audit-logs": "Audit logs", settings: "Payment settings",
};

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(String((body.error as Record<string, unknown> | undefined)?.message ?? "Request failed."));
  return body;
}

function nice(value: unknown) {
  if (value == null || value === "") return "—";
  if (typeof value === "string" && value.includes("T")) {
    const date = new Date(value);
    if (!Number.isNaN(date.valueOf())) return date.toLocaleString();
  }
  return String(value);
}

function EmptyState({
  title,
  description,
  onReset,
}: {
  title: string;
  description: string;
  onReset?: () => void;
}) {
  return (
    <div className="admin-empty-state admin-empty-card" role="status">
      <span className="admin-empty-icon" aria-hidden="true">
        <CircleDashed size={18} />
      </span>
      <div className="admin-empty-copy">
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      {onReset && (
        <button type="button" className="admin-secondary-button admin-empty-reset" onClick={onReset}>
          Reset filters
        </button>
      )}
    </div>
  );
}

function Table({
  rows,
  fields,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your search or filters, or check back later.",
  onReset,
}: {
  rows: RecordItem[];
  fields: [string, string][];
  emptyTitle?: string;
  emptyDescription?: string;
  onReset?: () => void;
}) {
  if (!rows.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} onReset={onReset} />;
  }
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>{fields.map(([label]) => <th key={label}>{label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={String(row.id ?? i)}>
              {fields.map(([, key]) => <td key={key}>{nice(row[key])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminOperations({ section }: { section: Section }) {
  const [rows, setRows] = useState<RecordItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [methods, setMethods] = useState<RecordItem[]>([]);
  const [universities, setUniversities] = useState<RecordItem[]>([]);
  const [universityId, setUniversityId] = useState("");
  const [method, setMethod] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("date_desc");
  const [paymentStats, setPaymentStats] = useState<RecordItem>({});
  const [contentType, setContentType] = useState("all");
  const [contentAccess, setContentAccess] = useState("all");
  const [contentSubject, setContentSubject] = useState("");
  const [contentSort, setContentSort] = useState("updated_desc");
  const [contentStats, setContentStats] = useState<RecordItem>({});
  const [contentSubjects, setContentSubjects] = useState<string[]>([]);
  const [contentSaving, setContentSaving] = useState(false);
  const [decisionModal, setDecisionModal] = useState<{
    id: string;
    studentName: string;
    action: "approve" | "reject" | "needs_info";
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [editingMethod, setEditingMethod] = useState<string | null>(null);
  const [methodDraft, setMethodDraft] = useState<{ holder: string; identifier: string }>({
    holder: "",
    identifier: "",
  });
  const [methodPasswordModal, setMethodPasswordModal] = useState<{
    mode: "edit" | "toggle";
    method: RecordItem;
    holder: string;
    identifier: string;
    active: boolean;
  } | null>(null);
  const [adminPassword, setAdminPassword] = useState("");
  const [methodPasswordError, setMethodPasswordError] = useState("");
  const [methodSaving, setMethodSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    if (section === "settings") {
      setBusy(true); setError("");
      try { const data = await readJson(await fetch("/api/admin/config", { cache: "no-store" })); setMethods((data.payment_methods as RecordItem[]) ?? []); }
      catch (e) { setError(e instanceof Error ? e.message : "Unable to load settings."); }
      finally { setBusy(false); }
      return;
    }
    const route: Record<Exclude<Section, "settings">, string> = {
      payments: "/api/admin/requests", access: "/api/admin/entitlements", content: "/api/admin/content", "audit-logs": "/api/admin/audit",
    };
    const params = new URLSearchParams({ page: String(page), q: debouncedQuery });
    if (section === "payments") {
      params.set("status", status === "all" ? "" : status);
      params.set("method", method === "all" ? "" : method);
      params.set("from", dateFrom); params.set("to", dateTo); params.set("sort", sort);
    }
    if (section === "access") params.set("access", status);
    if (section === "content") params.set("status", status);
    if (section === "content" && universityId) params.set("university", universityId);
    if (section === "content") {
      params.set("type", contentType); params.set("access", contentAccess); params.set("subject", contentSubject); params.set("sort", contentSort);
    }
    setBusy(true); setError("");
    try {
      const [data, universityData, statsData] = await Promise.all([
        fetch(`${route[section]}?${params}`, { cache: "no-store" }).then(readJson),
        section === "content" ? fetch("/api/admin/universities", { cache: "no-store" }).then(readJson) : Promise.resolve({ universities: [] }),
        section === "payments" ? fetch("/api/admin/payment-stats", { cache: "no-store" }).then(readJson) : Promise.resolve({}),
      ]);
      const universityResult = universityData as Record<string, unknown>;
      setUniversities(((universityResult.items ?? universityResult.universities) as RecordItem[]) ?? []);
      const list = (data.requests ?? data.items ?? data.events ?? []) as RecordItem[];
      setRows(list); setTotal(Number(data.total ?? 0));
      setPaymentStats(statsData);
      if (section === "content") {
        setContentStats((data.stats as RecordItem) ?? {});
        setContentSubjects(Array.isArray(data.subjects) ? (data.subjects as unknown[]).filter((x): x is string => typeof x === "string") : []);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load records."); }
    finally { setBusy(false); }
  }, [page, debouncedQuery, section, status, universityId, method, dateFrom, dateTo, sort, contentType, contentAccess, contentSubject, contentSort]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  function openDecision(id: unknown, studentName: unknown, action: "approve" | "reject" | "needs_info") {
    setDecisionModal({ id: String(id), studentName: String(studentName ?? "Student"), action });
    setDecisionReason("");
  }

  async function submitDecision(event: FormEvent) {
    event.preventDefault();
    if (!decisionModal) return;
    const reason = decisionReason.trim();
    if (decisionModal.action !== "approve" && reason.length < 3) {
      setError("Please enter a reason of at least 3 characters.");
      return;
    }
    setDecisionBusy(true);
    setNotice("");
    setError("");
    try {
      await readJson(await fetch(`/api/admin/requests/${decisionModal.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: decisionModal.action, reason }),
      }));
      setNotice(
        decisionModal.action === "needs_info"
          ? "Request returned for resubmission / more information."
          : `Request ${decisionModal.action}d.`,
      );
      setDecisionModal(null);
      setDecisionReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Decision could not be saved.");
    } finally {
      setDecisionBusy(false);
    }
  }

  function startEditMethod(method: RecordItem) {
    setEditingMethod(String(method.method));
    setMethodDraft({
      holder: String(method.account_holder ?? ""),
      identifier: String(method.account_identifier ?? ""),
    });
  }

  function requestSaveMethod(event: FormEvent<HTMLFormElement>, method: RecordItem) {
    event.preventDefault();
    setError("");
    setNotice("");
    setMethodPasswordError("");
    setAdminPassword("");
    setMethodPasswordModal({
      mode: "edit",
      method,
      holder: methodDraft.holder.trim(),
      identifier: methodDraft.identifier.trim(),
      active: method.active === true,
    });
  }

  function requestToggleMethod(method: RecordItem) {
    setError("");
    setNotice("");
    setMethodPasswordError("");
    setAdminPassword("");
    setMethodPasswordModal({
      mode: "toggle",
      method,
      holder: String(method.account_holder ?? ""),
      identifier: String(method.account_identifier ?? ""),
      active: method.active !== true,
    });
  }

  async function confirmSaveMethod(event: FormEvent) {
    event.preventDefault();
    if (!methodPasswordModal) return;
    setMethodSaving(true);
    setMethodPasswordError("");
    setError("");
    try {
      await readJson(await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: methodPasswordModal.method.method,
          account_holder: methodPasswordModal.holder,
          account_identifier: methodPasswordModal.identifier,
          active: methodPasswordModal.active,
          display_order: typeof methodPasswordModal.method.display_order === "number"
            ? methodPasswordModal.method.display_order
            : undefined,
          password: adminPassword,
        }),
      }));
      const savedName = String(methodPasswordModal.method.method);
      const wasToggle = methodPasswordModal.mode === "toggle";
      const nextActive = methodPasswordModal.active;
      setMethodPasswordModal(null);
      if (!wasToggle) setEditingMethod(null);
      setAdminPassword("");
      setNotice(
        wasToggle
          ? nextActive
            ? `${savedName} is now active and visible in the student app.`
            : `${savedName} is now inactive and hidden from the student app.`
          : `${savedName} account details updated.`,
      );
      await load();
    } catch (e) {
      setMethodPasswordError(e instanceof Error ? e.message : "Payment account could not be saved.");
    } finally {
      setMethodSaving(false);
    }
  }

  async function createContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    setError(""); setNotice(""); setContentSaving(true);
    try {
      const payload: Record<string, unknown> = Object.fromEntries(data); payload.is_free_preview = data.get("is_free_preview") === "on";
      const created = await readJson(await fetch("/api/admin/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }));
      const file = data.get("file");
      if (file instanceof File && file.size) {
        const upload = new FormData(); upload.set("file", file); upload.set("content_id", String(created.id));
        await readJson(await fetch("/api/admin/content/files", { method: "POST", body: upload }));
      }
      setNotice("Draft created. Review the details and publish when it is ready."); form.reset(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Content could not be saved."); }
    finally { setContentSaving(false); }
  }

  async function setContentState(id: unknown, next: string) {
    try { await readJson(await fetch(`/api/admin/content/${String(id)}/state`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) })); setNotice(`Content ${next}.`); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Content status could not be changed."); }
  }

  async function editContent(event: FormEvent<HTMLFormElement>, row: RecordItem) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); setError(""); setNotice("");
    try {
      const payload: Record<string, unknown> = Object.fromEntries([...data].filter(([key]) => key !== "file")); payload.is_free_preview = data.get("is_free_preview") === "on";
      await readJson(await fetch(`/api/admin/content/${String(row.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }));
      const file = data.get("file");
      if (file instanceof File && file.size) { const upload = new FormData(); upload.set("file", file); upload.set("content_id", String(row.id)); await readJson(await fetch("/api/admin/content/files", { method: "POST", body: upload })); }
      setNotice("Content details saved."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Content details could not be saved."); }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));
  return <main className="admin-content admin-operations" aria-labelledby="admin-operations-title">
    <AdminToastStack error={error} notice={notice} onClearError={() => setError("")} onClearNotice={() => setNotice("")} />
    <p className="admin-eyebrow">Administration / {titles[section]}</p>
    <div className="admin-operations-heading"><div><h1 id="admin-operations-title">{titles[section]}</h1><p>Manage this area using the platform’s protected administration tools.</p></div>
      {section === "payments" && <span className="admin-status-pill">ETB · Manual review</span>}</div>
    {section === "settings" ? <section className="admin-operation-grid" aria-label="Payment accounts">
      {methods.map((method) => {
        const isActive = method.active === true;
        const m = String(method.method);
        const isEditing = editingMethod === m;
        return (
          <article className="admin-operation-card admin-payment-method-card" key={m}>
            <div className="admin-method-card-head">
              <div className="admin-method-brand">
                <PaymentMethodLogo method={m} />
                <div>
                  <h2>{m}</h2>
                  <span>{isActive ? "Visible in student app" : "Hidden from student app"}</span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label={`${m} status: ${isActive ? "Active" : "Inactive"}`}
                className={`admin-switch ${isActive ? "is-active" : "is-inactive"}`}
                onClick={() => requestToggleMethod(method)}
              >
                <span className="admin-switch-track" aria-hidden="true">
                  <span className="admin-switch-thumb" />
                </span>
                <span className="admin-switch-label">{isActive ? "Active" : "Inactive"}</span>
              </button>
            </div>

            {isEditing ? (
              <form className="admin-method-edit-form" onSubmit={(e) => requestSaveMethod(e, method)}>
                <label>
                  <span>Account holder name</span>
                  <input
                    value={methodDraft.holder}
                    onChange={(e) => setMethodDraft((prev) => ({ ...prev, holder: e.target.value }))}
                    maxLength={120}
                    minLength={2}
                    required
                    autoFocus
                  />
                </label>
                <label>
                  <span>{m === "Telebirr" ? "Phone number" : "Account number"}</span>
                  <input
                    value={methodDraft.identifier}
                    onChange={(e) => setMethodDraft((prev) => ({ ...prev, identifier: e.target.value }))}
                    maxLength={120}
                    minLength={3}
                    required
                  />
                </label>
                <div className="admin-method-card-foot">
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() => setEditingMethod(null)}
                  >
                    Cancel
                  </button>
                  <button className="admin-primary-button" type="submit">Save changes</button>
                </div>
              </form>
            ) : (
              <>
                <dl className="admin-method-readonly">
                  <div>
                    <dt>Account holder name</dt>
                    <dd>{nice(method.account_holder)}</dd>
                  </div>
                  <div>
                    <dt>{m === "Telebirr" ? "Phone number" : "Account number"}</dt>
                    <dd>{nice(method.account_identifier)}</dd>
                  </div>
                </dl>
                <div className="admin-method-card-foot">
                  <span className="admin-period-note">Updated {nice(method.updated_at)}</span>
                  <button
                    type="button"
                    className="admin-secondary-button admin-method-edit-btn"
                    onClick={() => startEditMethod(method)}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>
              </>
            )}
          </article>
        );
      })}
      {busy && <p role="status">Loading payment accounts…</p>}
      {!busy && methods.length === 0 && <EmptyState title="No payment accounts found" description="Available payment methods will appear here once configured in the database." />}
    </section> : <>
      {section === "payments" ? (
        <section className="admin-student-directory-panel" aria-label="Payment search and filters">
          <form
            className="admin-student-search-bar admin-university-search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setDebouncedQuery(query.trim());
            }}
          >
            <div className="admin-student-search">
              <label htmlFor="admin-payment-search-input">Search payment requests</label>
              <div className="admin-student-search-box">
                <input
                  id="admin-payment-search-input"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  maxLength={100}
                  placeholder="Search by student name, email, or reference..."
                  autoComplete="off"
                />
                <button className="admin-student-search-button" type="submit" aria-label="Search payments">
                  <Search size={15} aria-hidden="true" />
                  <span>Search</span>
                </button>
              </div>
            </div>
            <span className="admin-result-count" aria-live="polite">
              {busy ? "Loading…" : `${total} records`}
            </span>
          </form>

          <div className="admin-student-filters">
            <label>
              <span>Status</span>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All requests</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="needs_info">Needs information</option>
              </select>
            </label>
            <label>
              <span>Payment method</span>
              <select
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All methods</option>
                <option value="CBE">CBE</option>
                <option value="Telebirr">Telebirr</option>
              </select>
            </label>
            <DateSelector
              label="From date"
              value={dateFrom}
              onChange={(next) => {
                setDateFrom(next);
                setPage(1);
              }}
            />
            <DateSelector
              label="To date"
              value={dateTo}
              onChange={(next) => {
                setDateTo(next);
                setPage(1);
              }}
            />
            <label>
              <span>Sort</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="date_desc">Time: Newest first</option>
                <option value="date_asc">Time: Oldest first</option>
                <option value="name_asc">Alphabetical: A–Z</option>
                <option value="name_desc">Alphabetical: Z–A</option>
              </select>
            </label>
            {(query || status !== "all" || method !== "all" || dateFrom || dateTo || sort !== "date_desc") && (
              <button
                type="button"
                className="admin-student-clear-link"
                onClick={() => {
                  setQuery("");
                  setDebouncedQuery("");
                  setStatus("all");
                  setMethod("all");
                  setDateFrom("");
                  setDateTo("");
                  setSort("date_desc");
                  setPage(1);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="admin-student-directory-panel" aria-label={`${titles[section]} search and filters`}>
          <form
            className="admin-student-search-bar admin-university-search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setDebouncedQuery(query.trim());
            }}
          >
            <div className="admin-student-search">
              <label htmlFor={`admin-${section}-search-input`}>Search {titles[section].toLowerCase()}</label>
              <div className="admin-student-search-box">
                <input
                  id={`admin-${section}-search-input`}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  maxLength={100}
                  placeholder={
                    section === "access"
                      ? "Search by student name, email, or reference..."
                      : section === "content"
                        ? "Search by title, subject, or module..."
                        : "Search by administrator, action, or target..."
                  }
                  autoComplete="off"
                />
                <button className="admin-student-search-button" type="submit" aria-label={`Search ${titles[section].toLowerCase()}`}>
                  <Search size={15} aria-hidden="true" />
                  <span>Search</span>
                </button>
              </div>
            </div>
            <span className="admin-result-count" aria-live="polite">
              {busy ? "Loading…" : `${total} records`}
            </span>
          </form>

          {section === "content" && (
            <div className="admin-student-filters">
              <label>
                <span>Status</span>
                <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                  {[["all","All content"],["draft","Drafts"],["published","Published"],["archived","Archived"]].map(([v,l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label>
                <span>University scope</span>
                <select value={universityId} onChange={(e) => { setUniversityId(e.target.value); setPage(1); }}>
                  <option value="">All universities</option>
                  {universities.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)}</option>)}
                </select>
              </label>
              <label>
                <span>Subject</span>
                <select value={contentSubject} onChange={e=>{setContentSubject(e.target.value);setPage(1);}}>
                  <option value="">All subjects</option>
                  {contentSubjects.map(x=><option key={x}>{x}</option>)}
                </select>
              </label>
              <label>
                <span>Type</span>
                <select value={contentType} onChange={e=>{setContentType(e.target.value);setPage(1);}}>
                  <option value="all">All types</option>
                  <option value="module_pdf">Module PDF</option>
                  <option value="notes">Notes</option>
                  <option value="study_material">Study material</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label>
                <span>Access</span>
                <select value={contentAccess} onChange={e=>{setContentAccess(e.target.value);setPage(1);}}>
                  <option value="all">Free and premium</option>
                  <option value="free">Free preview</option>
                  <option value="premium">Premium</option>
                </select>
              </label>
              <label>
                <span>Sort</span>
                <select value={contentSort} onChange={e=>setContentSort(e.target.value)}>
                  <option value="updated_desc">Recently updated</option>
                  <option value="updated_asc">Least recently updated</option>
                  <option value="title_asc">Title A–Z</option>
                  <option value="title_desc">Title Z–A</option>
                </select>
              </label>
              {(query || status !== "all" || universityId || contentSubject || contentType !== "all" || contentAccess !== "all" || contentSort !== "updated_desc") && (
                <button
                  type="button"
                  className="admin-student-clear-link"
                  onClick={() => {
                    setQuery("");
                    setDebouncedQuery("");
                    setStatus("all");
                    setUniversityId("");
                    setContentSubject("");
                    setContentType("all");
                    setContentAccess("all");
                    setContentSort("updated_desc");
                    setPage(1);
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </section>
      )}
      {section === "payments" && <><div className="admin-stat-grid admin-payment-stat-grid">{[["Approved total",`${nice(paymentStats.approved_value)} ETB`],["Pending value",`${nice(paymentStats.pending_value)} ETB`],["Approved count",nice(paymentStats.approved_count)],["Rejected count",nice(paymentStats.rejected_count)],["Active permanent access",nice(paymentStats.active_permanent_access)]].map(([label,value])=><article className="admin-stat-card" key={label}><p className="admin-stat-label">{label}</p><p className="admin-stat-value">{value}</p><p className="admin-stat-detail">{label === "Approved total" ? "Approved records only" : "Current Supabase totals"}</p></article>)}</div><section className="admin-operation-card"><h2>Approved and pending totals by method</h2><div className="admin-method-totals-grid">{Array.isArray(paymentStats.by_method)&&(paymentStats.by_method as RecordItem[]).map(item=>{const m = String(item.method); return <article className="admin-method-card" key={m}><div className="admin-method-card-head"><div className="admin-method-brand"><PaymentMethodLogo method={m} /><div><strong>{m}</strong><span>{m === "CBE" ? "Commercial Bank of Ethiopia" : "Ethio telecom mobile money"}</span></div></div><span className="admin-status-pill status-approved">{nice(item.approved_count)} approved</span></div><div className="admin-method-metrics"><div><span>Confirmed revenue</span><strong className="admin-method-confirmed">{nice(item.approved_value)} ETB</strong></div><div><span>Pending review</span><strong className="admin-method-pending">{nice(item.pending_value)} ETB</strong></div></div></article>;})}</div></section><section className="admin-operation-card"><h2>Recent payment activity</h2>{Array.isArray(paymentStats.recent)&&paymentStats.recent.length>0?<ul className="admin-recent-list">{(paymentStats.recent as RecordItem[]).map(item=><li key={String(item.id)}><div><Link href={`/admin/payments/${String(item.id)}`}>{String(item.student_name)}</Link><span>{nice(item.created_at)}</span></div><div className="admin-recent-meta"><strong>{String(item.amount)} {String(item.currency)}</strong><span className={`admin-status-pill status-${String(item.status)}`}>{String(item.status)}</span></div></li>)}</ul>:<p>No recent payment activity yet.</p>}</section></>}
      {section === "content" && <><div className="admin-stat-grid">{[["All materials",contentStats.total],["Published",contentStats.published],["Free previews",contentStats.free_preview],["Premium",contentStats.premium]].map(([label,value])=><article className="admin-stat-card" key={String(label)}><p className="admin-stat-label">{String(label)}</p><p className="admin-stat-value">{nice(value)}</p></article>)}</div><form className="admin-operation-card admin-content-create" onSubmit={(e) => void createContent(e)}>
        <h2>Add educational material</h2><div className="admin-form-grid">
          <label>Title<input name="title" required minLength={2} maxLength={180} /></label><label>Subject<input name="subject" required minLength={2} maxLength={140} /></label>
          <label>Module<input name="module" maxLength={180} /></label><label>Type<select name="content_type"><option value="module_pdf">Module PDF</option><option value="notes">Study notes</option><option value="study_material">Study material</option><option value="other">Other</option></select></label>
          <label className="admin-form-wide">Description<textarea name="description" rows={2} maxLength={2000} /></label><label>University scope<select name="university_id" defaultValue=""><option value="">Shared across universities</option>{universities.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)}</option>)}</select></label><label>File<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx" /></label><label className="admin-checkbox"><input name="is_free_preview" type="checkbox" /> Free preview (visible without permanent access)</label>
        </div><button className="admin-primary-button" type="submit" disabled={contentSaving}>{contentSaving ? "Saving material…" : "Save as draft"}</button>
      </form></>}
      {busy ? <div className="admin-empty-state admin-empty-card" role="status"><span className="admin-empty-icon" aria-hidden="true"><CircleDashed size={18} /></span><div className="admin-empty-copy"><strong>Loading {titles[section].toLowerCase()}…</strong><p>Fetching the latest records from Supabase.</p></div></div> : error ? null : section === "payments" ? <>
        {!rows.length ? <EmptyState title={query || status !== "all" || method !== "all" || dateFrom || dateTo ? "No matching payment requests" : "No payment requests yet"} description={query || status !== "all" || method !== "all" || dateFrom || dateTo ? "No payment requests match your current search or filter criteria." : "Student payment submissions will appear here for review."} onReset={query || status !== "all" || method !== "all" || dateFrom || dateTo ? () => { setQuery(""); setDebouncedQuery(""); setStatus("all"); setMethod("all"); setDateFrom(""); setDateTo(""); setSort("date_desc"); setPage(1); } : undefined} /> : <div className="admin-review-list">{rows.map((row) => <article className="admin-review-card" key={String(row.id)}>
          <div><strong>{nice(row.student_name)}</strong><span>{nice(row.student_email)} · {nice(row.university)}</span></div><div><strong>{nice(row.amount)} {nice(row.currency)}</strong><span>{nice(row.method)} · {nice(row.reference)}</span></div><div><span className={`admin-status-pill status-${String(row.status)}`}>{nice(row.status)}</span><span>{nice(row.created_at)}</span></div>
          <div className="admin-review-actions"><Link href={`/admin/payments/${String(row.id)}`}>Review</Link>{(row.status === "pending" || row.status === "needs_info") && <><button type="button" onClick={() => openDecision(row.id, row.student_name, "approve")}>Approve</button><button type="button" onClick={() => openDecision(row.id, row.student_name, "needs_info")}>Request resubmit</button><button type="button" className="admin-danger-outline-button" onClick={() => openDecision(row.id, row.student_name, "reject")}>Reject</button></>}</div>
        </article>)}</div>}
      </> : section === "content" ? <div className="admin-review-list">{rows.map((row) => <article className="admin-review-card" key={String(row.id)}>
        <div><strong>{nice(row.title)}</strong><span>{nice(row.subject)} · {nice(row.module)}</span><span>{nice(row.content_type)} · {row.is_free_preview ? "Free preview" : "Premium"}</span></div><div><span>{nice(row.university)}</span><span>{nice(row.file_name ?? "No file")}</span><span>{nice(row.mime_type)} · {row.file_size ? `${Math.ceil(Number(row.file_size)/1024)} KB` : "—"}</span></div><div><span className={`admin-status-pill status-${String(row.status)}`}>{nice(row.status)}</span><span>{nice(row.updated_at)}</span></div>
        <details className="admin-content-edit"><summary>Edit details or replace file</summary><form className="admin-form-grid" onSubmit={(e) => void editContent(e,row)}><label>Title<input name="title" required defaultValue={String(row.title ?? "")} /></label><label>Subject<input name="subject" required defaultValue={String(row.subject ?? "")} /></label><label>Module<input name="module" defaultValue={String(row.module ?? "")} /></label><label>Type<select name="content_type" defaultValue={String(row.content_type ?? "other")}><option value="module_pdf">Module PDF</option><option value="notes">Study notes</option><option value="study_material">Study material</option><option value="other">Other</option></select></label><label className="admin-form-wide">Description<textarea name="description" rows={2} defaultValue={String(row.description ?? "")} /></label><label>University scope<select name="university_id" defaultValue={String(row.university_id ?? "") }><option value="">Shared across universities</option>{universities.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)}</option>)}</select></label><label>Replacement file<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx" /></label><label className="admin-checkbox"><input name="is_free_preview" type="checkbox" defaultChecked={row.is_free_preview === true} /> Free preview</label><div className="admin-review-actions"><button type="submit">Save details</button>{Boolean(row.file_id) && <><a href={`/api/admin/content/files/${String(row.file_id)}`} target="_blank" rel="noreferrer">Open current file</a>{String(row.mime_type).includes("pdf")&&<a href={`/api/admin/content/files/${String(row.file_id)}`} target="_blank" rel="noreferrer">Preview PDF</a>}</>}{row.status === "draft" && <button type="button" onClick={() => void setContentState(row.id,"published")}>Publish</button>}{row.status === "published" && <><button type="button" onClick={() => void setContentState(row.id,"draft")}>Unpublish</button><button type="button" onClick={() => {if(window.confirm("Archive this material? Its metadata and file history will be preserved.")) void setContentState(row.id,"archived");}}>Archive</button></>}{row.status === "archived" && <button type="button" onClick={() => void setContentState(row.id,"draft")}>Restore draft</button>}</div></form></details>
      </article>)}{!rows.length && <EmptyState title={query || status !== "all" || universityId || contentSubject || contentType !== "all" || contentAccess !== "all" ? "No matching educational content" : "No educational content yet"} description={query || status !== "all" || universityId || contentSubject || contentType !== "all" || contentAccess !== "all" ? "Try clearing one or more filters to view all materials." : "Use the form above to add your first educational material."} onReset={query || status !== "all" || universityId || contentSubject || contentType !== "all" || contentAccess !== "all" ? () => { setQuery(""); setDebouncedQuery(""); setStatus("all"); setUniversityId(""); setContentSubject(""); setContentType("all"); setContentAccess("all"); setContentSort("updated_desc"); setPage(1); } : undefined} />}</div> : section === "access" ? <div className="admin-review-list">{rows.map(row=><article className="admin-review-card admin-access-card" key={String(row.id)}>
        <div className="admin-access-head">
          <div>
            <strong>{String(row.full_name)}</strong>
            <span>{String(row.email)} · {String(row.university)}</span>
          </div>
          <span className="admin-status-pill status-approved">Permanent access active</span>
        </div>
        <dl className="admin-access-meta">
          <div><dt>Payment</dt><dd>{nice(row.payment_amount)} {nice(row.payment_currency)} · {nice(row.payment_method)} ({nice(row.payment_reference)})</dd></div>
          <div><dt>Paid date</dt><dd>{nice(row.paid_at)}</dd></div>
          <div><dt>Approved date</dt><dd>{nice(row.granted_at)}</dd></div>
          <div><dt>Approved by</dt><dd>{nice(row.approved_by_name)}{row.approved_by_email && row.approved_by_email !== row.approved_by_name ? ` (${String(row.approved_by_email)})` : ""}</dd></div>
        </dl>
        <div className="admin-access-actions">
          <Link className="admin-access-detail-button" href={`/admin/students/${String(row.id)}`}>
            <span>Open student details</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </article>)}{!rows.length&&<EmptyState title={query ? "No matching approved students" : "No approved full-access students yet"} description={query ? "Try searching by another student name, email, or payment reference." : "Students appear here once their payment request is approved."} onReset={query ? () => { setQuery(""); setDebouncedQuery(""); setPage(1); } : undefined} />}</div> : <Table rows={rows} fields={[["When","occurred_at"],["Administrator","actor_email"],["Action","action"],["Target","target_type"],["Target ID","target_id"]]} emptyTitle={query ? "No matching audit logs" : "No audit logs recorded yet"} emptyDescription={query ? "Try a different administrator email, action, or target term." : "Administrative actions will be recorded here automatically."} onReset={query ? () => { setQuery(""); setDebouncedQuery(""); setPage(1); } : undefined} />}
      {!busy && <div className="admin-pagination"><button disabled={page <= 1} onClick={() => setPage((n) => Math.max(1,n-1))}>Previous</button><span>Page {page} of {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage((n) => Math.min(totalPages,n+1))}>Next</button></div>}
    </>}
    {methodPasswordModal && (
      <div className="admin-modal-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !methodSaving) setMethodPasswordModal(null); }}>
        <div className="admin-modal-panel admin-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="method-password-title">
          <div className="admin-modal-header">
            <div className="admin-modal-title-wrap">
              <span className="admin-modal-icon admin-modal-icon-warning" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div>
                <p className="admin-eyebrow">Security verification · {String(methodPasswordModal.method.method)}</p>
                <h2 id="method-password-title">
                  {methodPasswordModal.mode === "toggle"
                    ? methodPasswordModal.active
                      ? "Activate payment account?"
                      : "Deactivate payment account?"
                    : "Confirm payment account update"}
                </h2>
              </div>
            </div>
            <button type="button" className="admin-modal-close" onClick={() => !methodSaving && setMethodPasswordModal(null)} aria-label="Close dialog">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <p className="admin-confirm-copy">
            {methodPasswordModal.mode === "toggle" ? (
              methodPasswordModal.active ? (
                <>
                  Activating <strong>{String(methodPasswordModal.method.method)}</strong> will make it visible to students in the app. Enter your administrator password to confirm.
                </>
              ) : (
                <>
                  Deactivating <strong>{String(methodPasswordModal.method.method)}</strong> will hide it from students in the app. Enter your administrator password to confirm.
                </>
              )
            ) : (
              <>
                Updating <strong>{String(methodPasswordModal.method.method)}</strong> changes the payment details shown to students in the app. Enter your administrator password to confirm.
              </>
            )}
          </p>
          {methodPasswordError && (
            <div className="admin-alert admin-alert-error" role="alert">
              {methodPasswordError}
            </div>
          )}
          <form className="admin-modal-form" onSubmit={(e) => void confirmSaveMethod(e)}>
            <label>
              <span>Administrator password</span>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter your password"
                autoFocus
                required
              />
            </label>
            <div className="admin-modal-actions">
              <button type="button" className="admin-secondary-button" onClick={() => setMethodPasswordModal(null)} disabled={methodSaving}>
                Cancel
              </button>
              <button type="submit" className="admin-warning-button" disabled={methodSaving}>
                {methodSaving ? "Verifying…" : "Confirm & save"}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}
    {decisionModal && (
      <div className="admin-modal-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !decisionBusy) setDecisionModal(null); }}>
        <div className="admin-modal-panel" role="dialog" aria-modal="true" aria-labelledby="payment-decision-title">
          <div className="admin-modal-header">
            <div className="admin-modal-title-wrap">
              <div>
                <p className="admin-eyebrow">Payment decision · {decisionModal.studentName}</p>
                <h2 id="payment-decision-title">
                  {decisionModal.action === "approve"
                    ? "Approve payment request?"
                    : decisionModal.action === "reject"
                      ? "Reject payment request?"
                      : "Request payment resubmission?"}
                </h2>
              </div>
            </div>
            <button type="button" className="admin-modal-close" onClick={() => !decisionBusy && setDecisionModal(null)} aria-label="Close dialog">×</button>
          </div>
          <form className="admin-modal-form" onSubmit={(e) => void submitDecision(e)}>
            {decisionModal.action === "approve" ? (
              <p className="admin-confirm-copy">
                Approving this payment will grant <strong>{decisionModal.studentName}</strong> permanent full-platform access.
              </p>
            ) : (
              <label>
                <span>Reason for student</span>
                <input
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  minLength={3}
                  maxLength={500}
                  placeholder={decisionModal.action === "reject" ? "Explain why the payment was rejected" : "Explain what the student should resubmit"}
                  autoFocus
                  required
                />
              </label>
            )}
            <div className="admin-modal-actions">
              <button type="button" className="admin-secondary-button" onClick={() => setDecisionModal(null)} disabled={decisionBusy}>Cancel</button>
              <button
                type="submit"
                className={decisionModal.action === "reject" ? "admin-danger-button" : decisionModal.action === "needs_info" ? "admin-warning-button" : "admin-primary-button"}
                disabled={decisionBusy}
              >
                {decisionBusy ? "Saving…" : decisionModal.action === "approve" ? "Approve payment" : decisionModal.action === "reject" ? "Reject payment" : "Request resubmit"}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}
  </main>;
}
