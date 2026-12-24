"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Building2, CircleDashed, Plus, Search, Trash2, X } from "lucide-react";
import { AdminToastStack } from "@/components/admin/admin-toast";

type University = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
  student_count: number;
};

type Result = {
  total: number;
  page: number;
  page_size: number;
  items: University[];
};

type ConfirmAction = {
  type: "deactivate" | "delete";
  university: University;
};

export function UniversityManagement({ initial }: { initial: Result }) {
  const [data, setData] = useState(initial);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const isFirstRender = useRef(true);

  const load = useCallback(async (page = 1, q = search) => {
    const response = await fetch(
      `/api/admin/universities?page=${page}&q=${encodeURIComponent(q.trim())}`,
      { cache: "no-store" },
    );
    if (response.ok) {
      setData((await response.json()) as Result);
    } else {
      setError("University list could not be loaded.");
    }
  }, [search]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => void load(1, search), 250);
    return () => window.clearTimeout(timer);
  }, [search, load]);

  useEffect(() => {
    if (!modalOpen && !confirmAction) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        setModalOpen(false);
        setConfirmAction(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, confirmAction, busy]);

  function openAddModal() {
    setEditing(null);
    setName("");
    setModalError("");
    setModalOpen(true);
  }

  function openEditModal(row: University) {
    setEditing(row.id);
    setName(row.name);
    setModalError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (busy) return;
    setModalOpen(false);
    setEditing(null);
    setName("");
    setModalError("");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setModalError("");
    setError("");
    const response = await fetch("/api/admin/universities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editing, name }),
    });
    setBusy(false);
    if (!response.ok) {
      setModalError("University could not be saved. Check the name for duplicates.");
      return;
    }
    const wasEditing = Boolean(editing);
    setName("");
    setEditing(null);
    setModalOpen(false);
    setNotice(wasEditing ? "University updated." : "University added.");
    await load(data.page, search);
  }

  async function setUniversityActive(row: University, active: boolean) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/universities", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, active, confirm: !active }),
    });
    setBusy(false);
    if (!response.ok) {
      setError("University status could not be updated.");
      return;
    }
    setConfirmAction(null);
    setNotice(active ? `${row.name} activated.` : `${row.name} deactivated.`);
    await load(data.page, search);
  }

  async function deleteUniversity(row: University) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/universities", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, confirm: true }),
    });
    setBusy(false);
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      setConfirmAction(null);
      setError(payload?.error ?? "University could not be deleted.");
      return;
    }
    setConfirmAction(null);
    setNotice(`${row.name} deleted.`);
    const nextPage = data.items.length === 1 && data.page > 1 ? data.page - 1 : data.page;
    await load(nextPage, search);
  }

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    void load(1, search);
  }

  return (
    <main className="admin-content admin-operations">
      <AdminToastStack
        error={error}
        notice={notice}
        onClearError={() => setError("")}
        onClearNotice={() => setNotice("")}
      />

      <header className="admin-operations-heading">
        <div>
          <p className="admin-eyebrow">Administration / Universities</p>
          <h1>Universities</h1>
          <p>Maintain the active university choices used by student registration and profile refresh.</p>
        </div>
        <button type="button" className="admin-add-button" onClick={openAddModal}>
          <Plus size={16} aria-hidden="true" />
          <span>Add university</span>
        </button>
      </header>

      <section className="admin-student-directory-panel" aria-label="Universities list">
        <form className="admin-student-search-bar admin-university-search-bar" onSubmit={handleSearchSubmit}>
          <div className="admin-student-search">
            <label htmlFor="admin-university-search-input">Search universities</label>
            <div className="admin-student-search-box">
              <input
                id="admin-university-search-input"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                maxLength={100}
                placeholder="Search by university name..."
                autoComplete="off"
              />
              <button className="admin-student-search-button" type="submit" aria-label="Search universities">
                <Search size={15} aria-hidden="true" />
                <span>Search</span>
              </button>
            </div>
          </div>
          <span className="admin-result-count" aria-live="polite">
            {new Intl.NumberFormat("en").format(data.total)} universities
          </span>
        </form>

        <div className="admin-student-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Students</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.name}</th>
                  <td>
                    <span className={`admin-status-pill ${row.active ? "status-approved" : "status-archived"}`}>
                      {row.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>{row.student_count}</td>
                  <td>{new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(row.created_at))}</td>
                  <td>
                    <div className="admin-review-actions">
                      <button type="button" onClick={() => openEditModal(row)}>
                        Edit
                      </button>
                      {row.active ? (
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: "deactivate", university: row })}
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button type="button" onClick={() => void setUniversityActive(row, true)}>
                          Activate
                        </button>
                      )}
                      <button
                        type="button"
                        className="admin-danger-outline-button"
                        onClick={() => setConfirmAction({ type: "delete", university: row })}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.items.length && (
            <div className="admin-empty-state admin-empty-card" role="status">
              <span className="admin-empty-icon" aria-hidden="true">
                <CircleDashed size={18} />
              </span>
              <div className="admin-empty-copy">
                <strong>{search.trim() ? "No matching universities" : "No universities added yet"}</strong>
                <p>
                  {search.trim()
                    ? "Try a different university name or clear your search."
                    : "Click Add university above to create the first university."}
                </p>
              </div>
              {search.trim() && (
                <button
                  type="button"
                  className="admin-secondary-button admin-empty-reset"
                  onClick={() => setSearch("")}
                >
                  Clear search
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <nav className="admin-pagination" aria-label="University pages">
        <button disabled={data.page <= 1} onClick={() => void load(data.page - 1, search)}>
          Previous
        </button>
        <span>
          Page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))}
        </span>
        <button
          disabled={data.page * data.page_size >= data.total}
          onClick={() => void load(data.page + 1, search)}
        >
          Next
        </button>
      </nav>

      {modalOpen && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className="admin-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="university-modal-title"
          >
            <div className="admin-modal-header">
              <div className="admin-modal-title-wrap">
                <span className="admin-modal-icon" aria-hidden="true">
                  <Building2 size={18} />
                </span>
                <div>
                  <p className="admin-eyebrow">{editing ? "Update record" : "New record"}</p>
                  <h2 id="university-modal-title">{editing ? "Edit university" : "Add university"}</h2>
                </div>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={closeModal}
                aria-label="Close dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {modalError && (
              <div className="admin-alert admin-alert-error" role="alert">
                {modalError}
              </div>
            )}

            <form className="admin-modal-form" onSubmit={(e) => void save(e)}>
              <label>
                <span>University name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={160}
                  placeholder="e.g. Addis Ababa University"
                  autoFocus
                  required
                />
              </label>
              <div className="admin-modal-actions">
                <button type="button" className="admin-secondary-button" onClick={closeModal} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="admin-primary-button" disabled={busy}>
                  {busy ? "Saving…" : editing ? "Save changes" : "Add university"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmAction && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setConfirmAction(null);
          }}
        >
          <div
            className="admin-modal-panel admin-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="university-confirm-title"
          >
            <div className="admin-modal-header">
              <div className="admin-modal-title-wrap">
                <span
                  className={`admin-modal-icon ${
                    confirmAction.type === "delete" ? "admin-modal-icon-danger" : "admin-modal-icon-warning"
                  }`}
                  aria-hidden="true"
                >
                  {confirmAction.type === "delete" ? <Trash2 size={18} /> : <AlertTriangle size={18} />}
                </span>
                <div>
                  <p className="admin-eyebrow">
                    {confirmAction.type === "delete" ? "Permanent action" : "Confirm status change"}
                  </p>
                  <h2 id="university-confirm-title">
                    {confirmAction.type === "delete" ? "Delete university?" : "Deactivate university?"}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => !busy && setConfirmAction(null)}
                aria-label="Close confirmation dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <p className="admin-confirm-copy">
              {confirmAction.type === "delete" ? (
                <>
                  You are about to permanently delete <strong>{confirmAction.university.name}</strong>.
                  Universities with linked students or educational content cannot be deleted.
                </>
              ) : (
                <>
                  Deactivating <strong>{confirmAction.university.name}</strong> will hide it from new
                  student registrations. Existing student profiles will retain this university.
                </>
              )}
            </p>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setConfirmAction(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className={confirmAction.type === "delete" ? "admin-danger-button" : "admin-warning-button"}
                disabled={busy}
                onClick={() =>
                  confirmAction.type === "delete"
                    ? void deleteUniversity(confirmAction.university)
                    : void setUniversityActive(confirmAction.university, false)
                }
              >
                {busy
                  ? "Processing…"
                  : confirmAction.type === "delete"
                    ? "Delete university"
                    : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
