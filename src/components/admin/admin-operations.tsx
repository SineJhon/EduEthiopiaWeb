"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AdminToastStack } from "@/components/admin/admin-toast";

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

function Table({ rows, fields }: { rows: RecordItem[]; fields: [string, string][] }) {
  if (!rows.length) return <div className="admin-empty-state" role="status"><strong>No records found</strong><p>Try changing the filter, or check back when records are available.</p></div>;
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr>{fields.map(([label]) => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={String(row.id ?? i)}>{fields.map(([, key]) => <td key={key}>{nice(row[key])}</td>)}</tr>)}</tbody></table></div>;
}

export function AdminOperations({ section }: { section: Section }) {
  const [rows, setRows] = useState<RecordItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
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
    const params = new URLSearchParams({ page: String(page), q: query });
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
  }, [page, query, section, status, universityId, method, dateFrom, dateTo, sort, contentType, contentAccess, contentSubject, contentSort]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  async function decide(id: unknown, action: "approve" | "reject" | "needs_info") {
    const reason = action === "approve" ? "" : window.prompt("Enter a short reason for the student:")?.trim();
    if (action !== "approve" && !reason) return;
    if (!window.confirm(`Confirm ${action === "needs_info" ? "request for more information" : action} for this payment?`)) return;
    setNotice(""); setError("");
    try {
      await readJson(await fetch(`/api/admin/requests/${String(id)}/decision`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, reason }),
      }));
      setNotice(`Request ${action === "needs_info" ? "returned for more information" : `${action}d`}.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Decision could not be saved."); }
  }

  async function saveMethod(event: FormEvent<HTMLFormElement>, method: RecordItem) {
    event.preventDefault(); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    if (!window.confirm(`Save the student-facing ${String(method.method)} account details and status?`)) return;
    try {
      await readJson(await fetch("/api/admin/config", { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: method.method, account_holder: form.get("holder"), account_identifier: form.get("identifier"), instructions: form.get("instructions"), additional_info: form.get("additional_info"), active: form.get("active") === "on", display_order: Number(form.get("display_order")), confirmed: true }) }));
      setNotice(`${String(method.method)} settings saved.`); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Settings could not be saved."); }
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
    {section === "settings" ? <section className="admin-operation-grid" aria-label="Payment method settings">
      {methods.map((method) => <form className="admin-operation-card admin-payment-method-card" key={String(method.method)} onSubmit={(e) => void saveMethod(e, method)}>
        <div className="admin-operations-heading"><h2>{String(method.method)}</h2><span className={`admin-status-pill ${method.active === true ? "status-approved" : "status-archived"}`}>{method.active === true ? "Active" : "Inactive"}</span></div>
        <p>Last updated: {nice(method.updated_at)}</p>
        <label>Account holder<input name="holder" maxLength={120} minLength={2} required defaultValue={String(method.account_holder ?? "")} /></label>
        <label>Account number or phone<input name="identifier" maxLength={120} minLength={3} required defaultValue={String(method.account_identifier ?? "")} /></label>
        <label>Payment instructions<textarea name="instructions" maxLength={1000} minLength={3} required rows={4} defaultValue={String(method.instructions ?? "")} /></label>
        <label>Additional information (optional)<textarea name="additional_info" maxLength={500} rows={2} defaultValue={String(method.additional_info ?? "")} /></label>
        <label>Display order<input name="display_order" type="number" min={0} max={1000} step={1} required defaultValue={String(method.display_order ?? 100)} /></label>
        <label className="admin-checkbox"><input type="checkbox" name="active" defaultChecked={method.active === true} /> Enable this payment method</label>
        <aside className="admin-student-preview"><p className="admin-section-kicker">Student preview</p><strong>{String(method.method)} · {String(method.account_holder || "Account holder")}</strong><p>{String(method.account_identifier || "Account number or phone")}</p><p>{String(method.instructions || "Payment instructions appear here.")}</p>{method.additional_info ? <small>{String(method.additional_info)}</small> : null}</aside>
        <button className="admin-primary-button" type="submit">Save payment method</button>
      </form>)}
      {busy && <p role="status">Loading payment methods…</p>}
      {!busy && methods.length === 0 && <p>No payment methods are configured.</p>}
      {!busy && methods.length > 0 && <p className="admin-student-privacy-note">The existing database supports CBE and Telebirr only. Methods are deactivated rather than deleted so payment history remains valid.</p>}
    </section> : <>
      <div className="admin-list-toolbar">
        <label className="admin-search-label">Search<input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search records" /></label>
        {section !== "audit-logs" && <label>Filter<select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          {(section === "payments" ? [["all","All requests"],["pending","Pending"],["approved","Approved"],["rejected","Rejected"],["needs_info","Needs information"]] : section === "access" ? [["all","All students"],["with_access","With access"],["without_access","Without access"]] : [["all","All content"],["draft","Drafts"],["published","Published"],["archived","Archived"]]).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
        </select></label>}
        {section === "payments" && <>
          <label>Payment method<select value={method} onChange={e=>{setMethod(e.target.value);setPage(1);}}><option value="all">All methods</option><option value="CBE">CBE</option><option value="Telebirr">Telebirr</option></select></label>
          <label>From<input type="date" value={dateFrom} onChange={e=>{setDateFrom(e.target.value);setPage(1);}} /></label>
          <label>To<input type="date" value={dateTo} onChange={e=>{setDateTo(e.target.value);setPage(1);}} /></label>
          <label>Sort<select value={sort} onChange={e=>setSort(e.target.value)}><option value="date_desc">Newest first</option><option value="date_asc">Oldest first</option><option value="amount_desc">Amount high to low</option><option value="amount_asc">Amount low to high</option></select></label>
        </>}
        {section === "content" && <label>University scope<select value={universityId} onChange={(e) => { setUniversityId(e.target.value); setPage(1); }}><option value="">All universities</option>{universities.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)}</option>)}</select></label>}
        {section === "content" && <>
          <label>Subject<select value={contentSubject} onChange={e=>{setContentSubject(e.target.value);setPage(1);}}><option value="">All subjects</option>{contentSubjects.map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Type<select value={contentType} onChange={e=>{setContentType(e.target.value);setPage(1);}}><option value="all">All types</option><option value="module_pdf">Module PDF</option><option value="notes">Notes</option><option value="study_material">Study material</option><option value="other">Other</option></select></label>
          <label>Access<select value={contentAccess} onChange={e=>{setContentAccess(e.target.value);setPage(1);}}><option value="all">Free and premium</option><option value="free">Free preview</option><option value="premium">Premium</option></select></label>
          <label>Sort<select value={contentSort} onChange={e=>setContentSort(e.target.value)}><option value="updated_desc">Recently updated</option><option value="updated_asc">Least recently updated</option><option value="title_asc">Title A–Z</option><option value="title_desc">Title Z–A</option></select></label>
        </>}
        <span className="admin-result-count">{busy ? "Loading…" : `${total} records`}</span>
      </div>
      {section === "payments" && <><div className="admin-stat-grid admin-payment-stat-grid">{[["Approved total",`${nice(paymentStats.approved_value)} ETB`],["Pending value",`${nice(paymentStats.pending_value)} ETB`],["Approved count",nice(paymentStats.approved_count)],["Rejected count",nice(paymentStats.rejected_count)],["Active permanent access",nice(paymentStats.active_permanent_access)]].map(([label,value])=><article className="admin-stat-card" key={label}><p className="admin-stat-label">{label}</p><p className="admin-stat-value">{value}</p><p className="admin-stat-detail">{label === "Approved total" ? "Approved records only" : "Current Supabase totals"}</p></article>)}</div><section className="admin-operation-card"><h2>Approved and pending totals by method</h2><div className="admin-review-list">{Array.isArray(paymentStats.by_method)&&(paymentStats.by_method as RecordItem[]).map(item=><p key={String(item.method)}><strong>{String(item.method)}:</strong> {nice(item.approved_count)} approved · {nice(item.approved_value)} ETB confirmed · {nice(item.pending_value)} ETB pending</p>)}</div></section><section className="admin-operation-card"><h2>Recent payment activity</h2>{Array.isArray(paymentStats.recent)&&(paymentStats.recent as RecordItem[]).map(item=><p key={String(item.id)}><Link href={`/admin/payments/${String(item.id)}`}>{String(item.student_name)}</Link> · {String(item.status)} · {String(item.amount)} {String(item.currency)} · {nice(item.created_at)}</p>)}</section></>}
      {section === "content" && <><div className="admin-stat-grid">{[["All materials",contentStats.total],["Published",contentStats.published],["Free previews",contentStats.free_preview],["Premium",contentStats.premium]].map(([label,value])=><article className="admin-stat-card" key={String(label)}><p className="admin-stat-label">{String(label)}</p><p className="admin-stat-value">{nice(value)}</p></article>)}</div><form className="admin-operation-card admin-content-create" onSubmit={(e) => void createContent(e)}>
        <h2>Add educational material</h2><div className="admin-form-grid">
          <label>Title<input name="title" required minLength={2} maxLength={180} /></label><label>Subject<input name="subject" required minLength={2} maxLength={140} /></label>
          <label>Module<input name="module" maxLength={180} /></label><label>Type<select name="content_type"><option value="module_pdf">Module PDF</option><option value="notes">Study notes</option><option value="study_material">Study material</option><option value="other">Other</option></select></label>
          <label className="admin-form-wide">Description<textarea name="description" rows={2} maxLength={2000} /></label><label>University scope<select name="university_id" defaultValue=""><option value="">Shared across universities</option>{universities.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)}</option>)}</select></label><label>File<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx" /></label><label className="admin-checkbox"><input name="is_free_preview" type="checkbox" /> Free preview (visible without permanent access)</label>
        </div><button className="admin-primary-button" type="submit" disabled={contentSaving}>{contentSaving ? "Saving material…" : "Save as draft"}</button>
      </form></>}
      {busy ? <div className="admin-empty-state" role="status">Loading {titles[section].toLowerCase()}…</div> : error ? null : section === "payments" ? <>
        {!rows.length ? <Table rows={[]} fields={[]} /> : <div className="admin-review-list">{rows.map((row) => <article className="admin-review-card" key={String(row.id)}>
          <div><strong>{nice(row.student_name)}</strong><span>{nice(row.student_email)} · {nice(row.university)}</span></div><div><strong>{nice(row.amount)} {nice(row.currency)}</strong><span>{nice(row.method)} · {nice(row.reference)}</span></div><div><span className={`admin-status-pill status-${String(row.status)}`}>{nice(row.status)}</span><span>{nice(row.created_at)}</span></div>
          <div className="admin-review-actions"><Link href={`/admin/payments/${String(row.id)}`}>Review</Link>{row.status === "pending" && <><button onClick={() => void decide(row.id,"approve")}>Approve</button><button onClick={() => void decide(row.id,"needs_info")}>Request info</button><button onClick={() => void decide(row.id,"reject")}>Reject</button></>}</div>
        </article>)}</div>}
      </> : section === "content" ? <div className="admin-review-list">{rows.map((row) => <article className="admin-review-card" key={String(row.id)}>
        <div><strong>{nice(row.title)}</strong><span>{nice(row.subject)} · {nice(row.module)}</span><span>{nice(row.content_type)} · {row.is_free_preview ? "Free preview" : "Premium"}</span></div><div><span>{nice(row.university)}</span><span>{nice(row.file_name ?? "No file")}</span><span>{nice(row.mime_type)} · {row.file_size ? `${Math.ceil(Number(row.file_size)/1024)} KB` : "—"}</span></div><div><span className={`admin-status-pill status-${String(row.status)}`}>{nice(row.status)}</span><span>{nice(row.updated_at)}</span></div>
        <details className="admin-content-edit"><summary>Edit details or replace file</summary><form className="admin-form-grid" onSubmit={(e) => void editContent(e,row)}><label>Title<input name="title" required defaultValue={String(row.title ?? "")} /></label><label>Subject<input name="subject" required defaultValue={String(row.subject ?? "")} /></label><label>Module<input name="module" defaultValue={String(row.module ?? "")} /></label><label>Type<select name="content_type" defaultValue={String(row.content_type ?? "other")}><option value="module_pdf">Module PDF</option><option value="notes">Study notes</option><option value="study_material">Study material</option><option value="other">Other</option></select></label><label className="admin-form-wide">Description<textarea name="description" rows={2} defaultValue={String(row.description ?? "")} /></label><label>University scope<select name="university_id" defaultValue={String(row.university_id ?? "") }><option value="">Shared across universities</option>{universities.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)}</option>)}</select></label><label>Replacement file<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx" /></label><label className="admin-checkbox"><input name="is_free_preview" type="checkbox" defaultChecked={row.is_free_preview === true} /> Free preview</label><div className="admin-review-actions"><button type="submit">Save details</button>{Boolean(row.file_id) && <><a href={`/api/admin/content/files/${String(row.file_id)}`} target="_blank" rel="noreferrer">Open current file</a>{String(row.mime_type).includes("pdf")&&<a href={`/api/admin/content/files/${String(row.file_id)}`} target="_blank" rel="noreferrer">Preview PDF</a>}</>}{row.status === "draft" && <button type="button" onClick={() => void setContentState(row.id,"published")}>Publish</button>}{row.status === "published" && <><button type="button" onClick={() => void setContentState(row.id,"draft")}>Unpublish</button><button type="button" onClick={() => {if(window.confirm("Archive this material? Its metadata and file history will be preserved.")) void setContentState(row.id,"archived");}}>Archive</button></>}{row.status === "archived" && <button type="button" onClick={() => void setContentState(row.id,"draft")}>Restore draft</button>}</div></form></details>
      </article>)}{!rows.length && <Table rows={[]} fields={[]} />}</div> : section === "access" ? <div className="admin-review-list">{rows.map(row=><article className="admin-review-card" key={String(row.id)}><div><strong>{String(row.full_name)}</strong><span>{String(row.email)} · {String(row.university)}</span><span>Payment: {nice(row.payment_amount)} {nice(row.payment_currency)} · {nice(row.payment_status)}</span><span>Granted: {nice(row.granted_at)} · {row.revoked===true?"Previously revoked":"Permanent access"}</span><Link href={`/admin/students/${String(row.id)}`}>Open student details</Link></div><div><span className={`admin-status-pill ${row.has_permanent_access?"status-approved":"status-archived"}`}>{row.has_permanent_access?"Permanent access active":row.revoked?"Historically revoked":"No access"}</span><span>Payment request: {nice(row.source_payment_request_id)}</span></div>{Array.isArray(row.revocation_history)&&(row.revocation_history as RecordItem[]).map((event,index)=><p key={index}>Historical revocation {nice(event.occurred_at)} by {nice(event.administrator)} · {String(event.reason??"")}</p>)}</article>)}{!rows.length&&<Table rows={[]} fields={[]}/>}</div> : <Table rows={rows} fields={[["When","occurred_at"],["Administrator","actor_email"],["Action","action"],["Target","target_type"],["Target ID","target_id"]]} />}
      {!busy && <div className="admin-pagination"><button disabled={page <= 1} onClick={() => setPage((n) => Math.max(1,n-1))}>Previous</button><span>Page {page} of {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage((n) => Math.min(totalPages,n+1))}>Next</button></div>}
    </>}
  </main>;
}
