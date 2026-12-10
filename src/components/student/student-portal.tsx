"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Row = Record<string, unknown>;
type PortalSection = "payments" | "access" | "content";
async function json(response: Response) { const data = await response.json() as Row; if (!response.ok) throw new Error(String((data.error as Row | undefined)?.message ?? "Request failed.")); return data; }
function text(value: unknown) { return value == null || value === "" ? "—" : String(value); }

export function StudentPortal({ section }: { section: PortalSection }) {
  const [data, setData] = useState<Row>({}); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(true); const [uploadProgress, setUploadProgress] = useState("");
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      if (section === "payments") { const [history, config] = await Promise.all([fetch("/api/payment-requests", { cache: "no-store" }).then(json), fetch("/api/plans", { cache: "no-store" }).then(json)]); setData({ ...history, ...config }); }
      else if (section === "access") setData(await json(await fetch("/api/entitlements", { cache: "no-store" })));
      else setData(await json(await fetch("/api/content", { cache: "no-store" })));
    } catch (e) { setError(e instanceof Error ? e.message : "Data is unavailable."); }
    finally { setBusy(false); }
  }, [section]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const payload = new FormData(form); payload.set("plan_id", "1"); payload.set("idempotency_key", crypto.randomUUID()); setError(""); setNotice(""); setUploadProgress("Uploading receipt and submitting request…");
    try { const result = await json(await fetch("/api/payment-requests", { method: "POST", body: payload })); setNotice(String(result.message ?? "Request submitted.")); form.reset(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Payment request failed."); }
    finally { setUploadProgress(""); }
  }
  async function openMaterial(id: unknown) { setError(""); try { const result = await json(await fetch(`/api/content/files/${String(id)}`, { cache: "no-store" })); if (typeof result.url === "string") window.location.assign(result.url); else throw new Error("Download link unavailable."); } catch (e) { setError(e instanceof Error ? e.message : "Download link unavailable."); } }
  const entries = (value: unknown) => Array.isArray(value) ? value as Row[] : [];
  const title = section === "payments" ? "Payment requests" : section === "access" ? "Your access" : "Learning resources";
  return <section className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8" aria-labelledby="student-portal-title">
    <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">Student space</p><h1 id="student-portal-title" className="mt-3 font-display text-3xl font-semibold text-ink">{title}</h1>
    <div className="mt-5 flex flex-wrap gap-3 text-sm"><Link className="underline" href="/dashboard">Profile</Link><Link className="underline" href="/dashboard/access">Access</Link><Link className="underline" href="/dashboard/payments">Payments</Link><Link className="underline" href="/dashboard/content">Learning resources</Link></div>
    {error && <p className="mt-5 border border-red-200 bg-red-50 p-4 text-sm text-red-900" role="alert">{error}</p>}{notice && <p className="mt-5 border border-green-200 bg-green-50 p-4 text-sm text-green-900" role="status">{notice}</p>}
    {busy ? <p className="mt-8" role="status">Loading…</p> : section === "payments" ? <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <form onSubmit={(e) => void submit(e)} className="grid content-start gap-4 border border-line bg-white p-6 shadow-soft">
        <h2 className="font-display text-xl font-semibold text-ink">Whole-platform access · 250 ETB</h2><p className="text-sm leading-6 text-muted">Pay using an active method and submit your reference with a receipt. Access is granted after administrator review.</p>
        {entries(data.payment_methods).filter((m) => m.active === true).map((m) => <div className="border border-line p-3 text-sm" key={String(m.method)}><strong>{text(m.method)}</strong><p>{text(m.account_holder)} · {text(m.account_identifier)}</p><p>{text(m.instructions)}</p></div>)}
        <label className="grid gap-1 text-sm">Payment method<select name="method" required className="min-h-11 border border-line bg-white px-3"><option value="">Select method</option>{entries(data.payment_methods).filter((m) => m.active === true).map((m) => <option key={String(m.method)}>{String(m.method)}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Payment reference<input name="reference" required maxLength={120} className="min-h-11 border border-line px-3" /></label><label className="grid gap-1 text-sm">Receipt (PDF or image, up to 5 MB)<input name="receipt" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required /></label>
        {uploadProgress && <p role="status" className="text-sm text-muted">{uploadProgress}</p>}<button className="min-h-11 bg-brand-700 px-4 font-semibold text-white" type="submit">Submit for review</button>
      </form>
      <section className="border border-line bg-white p-6 shadow-soft"><h2 className="font-display text-xl font-semibold text-ink">Your payment history</h2>{entries(data.requests).length ? <ul className="mt-4 divide-y divide-line">{entries(data.requests).map((r) => <li key={String(r.id)} className="grid gap-1 py-4 text-sm"><strong>{text(r.amount)} {text(r.currency)} · {text(r.status)}</strong><span>{text(r.method)} · {text(r.reference)}</span><span>{text(r.created_at)}</span>{r.reason ? <p className="text-muted">Administrator note: {text(r.reason)}</p> : null}{r.status === "needs_info" && <Resubmit request={r} onDone={load} />}</li>)}</ul> : <p className="mt-4 text-sm text-muted">No payment requests yet.</p>}</section>
    </div> : section === "access" ? <section className="mt-8 border border-line bg-white p-6 shadow-soft"><h2 className="font-display text-xl font-semibold text-ink">Permanent platform access</h2><p className="mt-3 text-sm">{data.has_permanent_access === true || entries(data.entitlements).length > 0 ? "Permanent access is active for your account." : "No permanent access is currently recorded. Submit a payment request to begin review."}</p></section>
    : <section className="mt-8 grid gap-4 sm:grid-cols-2">{entries(data.items ?? data.content).map((item) => <article key={String(item.id)} className="border border-line bg-white p-5 shadow-soft"><p className="text-xs font-bold uppercase tracking-wider text-brand-700">{text(item.subject)}</p><h2 className="mt-2 font-display text-lg font-semibold text-ink">{text(item.title)}</h2><p className="mt-2 text-sm text-muted">{text(item.module)} · {text(item.university ?? "Shared")}</p>{Boolean(item.file_id) && <button className="mt-4 text-sm font-semibold text-brand-700 underline" onClick={() => void openMaterial(item.file_id)}>Open material</button>}</article>)}{entries(data.items ?? data.content).length === 0 && <p className="border border-line bg-white p-6 text-sm text-muted">No published materials are available for your university yet.</p>}</section>}
  </section>;
}

function Resubmit({ request, onDone }: { request: Row; onDone: () => Promise<void> }) {
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; const body = new FormData(form); body.set("idempotency_key", crypto.randomUUID()); const res = await fetch(`/api/payment-requests/${String(request.id)}/resubmit`, { method: "POST", body }); const result = await res.json() as Row; if (!res.ok) setMessage(String((result.error as Row | undefined)?.message ?? "Resubmission failed.")); else { setMessage("Updated receipt submitted."); await onDone(); } }
  return <form className="grid gap-2" onSubmit={(e) => void submit(e)}><label>Replacement receipt<input type="file" name="receipt" required accept="application/pdf,image/jpeg,image/png,image/webp" /></label><label>Updated reference<input name="reference" maxLength={120} defaultValue={String(request.reference ?? "")} /></label><button className="w-fit border px-3 py-2" type="submit">Resubmit</button>{message && <span role="status">{message}</span>}</form>;
}
