"use client";

type Row = Record<string, unknown>;

export function StudentManagementDetail({
  student,
}: {
  student: Row;
  universities?: { id: string; name: string }[];
}) {
  const payments = Array.isArray(student.payments) ? (student.payments as Row[]) : [];
  const entitlement =
    student.entitlement && typeof student.entitlement === "object"
      ? (student.entitlement as Row)
      : null;

  return (
    <main className="admin-content admin-operations">
      <header>
        <p className="admin-eyebrow">Administration / Students / Profile</p>
        <h1>{String(student.full_name)}</h1>
        <p>
          {String(student.email)} · {String(student.university_name)}
        </p>
      </header>

      <section className="admin-operation-card">
        <h2>Profile</h2>
        <p>
          Student account · Registered{" "}
          {new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(
            new Date(String(student.created_at)),
          )}
        </p>
        <dl className="admin-student-details-list">
          <div>
            <dt>Full name</dt>
            <dd>{String(student.full_name)}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{String(student.email)}</dd>
          </div>
          <div>
            <dt>University</dt>
            <dd>{String(student.university_name)}</dd>
          </div>
        </dl>
        <p>Student profile editing is disabled.</p>
      </section>

      <section className="admin-operation-card">
        <h2>Permanent full-platform access</h2>
        {entitlement ? (
          <p>
            Permanent access active since {String(entitlement.granted_at)} · Related payment{" "}
            {String(entitlement.source_payment_request_id ?? "Unavailable")}. Approved access cannot
            be revoked.
          </p>
        ) : (
          <p>No active permanent access.</p>
        )}
      </section>

      <section className="admin-operation-card">
        <h2>Payments and review history</h2>
        {payments.length ? (
          payments.map((p) => (
            <article key={String(p.id)} className="admin-review-card">
              <div>
                <strong>
                  {String(p.method)} · {String(p.reference)}
                </strong>
                <span>{String(p.created_at)}</span>
              </div>
              <span className={`admin-status-pill status-${String(p.status)}`}>
                {String(p.status)} · {String(p.amount)} {String(p.currency)}
              </span>
              <div>
                {Array.isArray(p.history)
                  ? (p.history as Row[]).map((h, i) => (
                      <p key={i}>
                        {String(h.action)} — {String(h.reason ?? "")} ({String(h.administrator ?? "")}
                        , {String(h.created_at)})
                      </p>
                    ))
                  : null}
              </div>
            </article>
          ))
        ) : (
          <p>No payment requests.</p>
        )}
      </section>

      <section className="admin-operation-card">
        <h2>Student history</h2>
        {Array.isArray(student.audit_history) && (student.audit_history as Row[]).length ? (
          (student.audit_history as Row[]).map((x, i) => (
            <p key={i}>
              {String(x.action)} · {String(x.occurred_at)}
            </p>
          ))
        ) : (
          <p>No recorded history for this student.</p>
        )}
      </section>
    </main>
  );
}
