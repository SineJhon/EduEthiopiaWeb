"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ExternalLink, X } from "lucide-react";
import { AdminToastStack } from "@/components/admin/admin-toast";

type Detail = Record<string, unknown>;
type DecisionAction = "approve" | "reject" | "needs_info";

function formatValue(value: unknown) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" && value.includes("T")) {
    const date = new Date(value);
    if (!Number.isNaN(date.valueOf())) return date.toLocaleString();
  }
  return String(value);
}

export function PaymentReview({ id }: { id: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [decisionAction, setDecisionAction] = useState<DecisionAction | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetch(`/api/admin/requests/${id}`, { cache: "no-store" })
      .then(async (r) => {
        const value = (await r.json()) as Detail;
        if (!r.ok) {
          throw new Error(String((value.error as Detail | undefined)?.message ?? "Request unavailable."));
        }
        if (alive) setDetail(value);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "Request unavailable.");
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  async function submitDecision(event: FormEvent) {
    event.preventDefault();
    if (!decisionAction) return;
    const trimmed = reason.trim();
    if (decisionAction !== "approve" && trimmed.length < 3) {
      setError("Please enter a reason of at least 3 characters.");
      return;
    }
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(`/api/admin/requests/${id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: decisionAction, reason: trimmed }),
      });
      const body = (await r.json()) as Detail;
      if (!r.ok) {
        throw new Error(String((body.error as Detail | undefined)?.message ?? "Decision failed."));
      }
      if (decisionAction === "reject") {
        router.replace("/admin/payment-applications");
        return;
      }
      const nextStatus =
        decisionAction === "needs_info"
          ? "needs_info"
          : "approved";
      setNotice("Decision recorded.");
      setDetail((old) => (old ? { ...old, status: nextStatus } : old));
      setDecisionAction(null);
      setReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Decision failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (busy) {
    return (
      <main className="admin-content admin-operations">
        <div className="admin-empty-state" role="status">
          <strong>Loading payment request…</strong>
          <p>Fetching request details and receipt preview.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-content admin-operations">
      <AdminToastStack
        error={error}
        notice={notice}
        onClearError={() => setError("")}
        onClearNotice={() => setNotice("")}
      />

      <Link className="admin-student-back-link" href="/admin/payment-applications">
        <ArrowLeft size={14} aria-hidden="true" />
        <span>Back to payment applications</span>
      </Link>

      <div className="admin-operations-heading">
        <div>
          <p className="admin-eyebrow">Administration / Payment review</p>
          <h1>Review payment</h1>
        </div>
        {detail && (
          <span className={`admin-status-pill status-${String(detail.status)}`}>
            {String(detail.status)}
          </span>
        )}
      </div>

      {detail && (
        <section className="admin-operation-card admin-review-detail-card">
          <h2>Request details</h2>
          <dl className="admin-student-details-list">
            {[
              ["Student", "student_name"],
              ["Email", "student_email"],
              ["University", "university"],
              ["Method", "method"],
              ["Reference", "reference"],
              ["Amount", "amount"],
              ["Currency", "currency"],
              ["Status", "status"],
              ["Submitted", "created_at"],
              ["Permanent access", "has_permanent_access"],
              ["Access granted", "entitlement_granted_at"],
            ].map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{formatValue(detail[key])}</dd>
              </div>
            ))}
          </dl>

          <section className="admin-review-section">
            <div className="admin-review-section-head">
              <h3>Private receipt preview</h3>
              <a
                className="admin-secondary-button"
                href={`/api/admin/requests/${id}/receipt`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Open in new tab</span>
              </a>
            </div>
            <iframe
              className="admin-receipt-preview"
              title="Private payment receipt"
              src={`/api/admin/requests/${id}/receipt`}
              loading="lazy"
            />
          </section>

          {Array.isArray(detail.history) && (detail.history as Detail[]).length > 0 && (
            <section className="admin-review-section">
              <h3>Previous decisions</h3>
              <ul className="admin-recent-list">
                {(detail.history as Detail[]).map((event, index) => (
                  <li key={`${String(event.created_at)}-${index}`}>
                    <div>
                      <strong>{String(event.action)}</strong>
                      <span>{String(event.actor_email)}</span>
                    </div>
                    <div className="admin-recent-meta">
                      <span>{formatValue(event.created_at)}</span>
                      {event.reason ? <span>{String(event.reason)}</span> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {["pending", "needs_info"].includes(String(detail.status)) && (
            <div className="admin-review-actions admin-review-decision-bar">
              <button
                type="button"
                className="admin-primary-button"
                onClick={() => {
                  setReason("");
                  setDecisionAction("approve");
                }}
              >
                Approve payment
              </button>
              <button
                type="button"
                onClick={() => {
                  setReason("");
                  setDecisionAction("needs_info");
                }}
              >
                Request resubmit
              </button>
              <button
                type="button"
                className="admin-danger-outline-button"
                onClick={() => {
                  setReason("");
                  setDecisionAction("reject");
                }}
              >
                Reject payment
              </button>
            </div>
          )}
        </section>
      )}

      {decisionAction && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setDecisionAction(null);
          }}
        >
          <div className="admin-modal-panel" role="dialog" aria-modal="true" aria-labelledby="review-decision-title">
            <div className="admin-modal-header">
              <div className="admin-modal-title-wrap">
                <div>
                  <p className="admin-eyebrow">Payment decision</p>
                  <h2 id="review-decision-title">
                    {decisionAction === "approve"
                      ? "Approve payment request?"
                      : decisionAction === "reject"
                        ? "Reject payment request?"
                        : "Request payment resubmission?"}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => !submitting && setDecisionAction(null)}
                aria-label="Close dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form className="admin-modal-form" onSubmit={(e) => void submitDecision(e)}>
              {decisionAction === "approve" ? (
                <p className="admin-confirm-copy">
                  Grant permanent access to this student?
                </p>
              ) : (
                <label>
                  <span>Reason for student</span>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    minLength={3}
                    maxLength={500}
                    placeholder={
                      decisionAction === "reject"
                        ? "Explain why the payment was rejected"
                        : "Explain what the student should resubmit"
                    }
                    autoFocus
                    required
                  />
                </label>
              )}
              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => setDecisionAction(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={
                    decisionAction === "reject"
                      ? "admin-danger-button"
                      : decisionAction === "needs_info"
                        ? "admin-warning-button"
                        : "admin-primary-button"
                  }
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving…"
                    : decisionAction === "approve"
                      ? "Approve payment"
                      : decisionAction === "reject"
                        ? "Reject payment"
                        : "Request resubmit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
