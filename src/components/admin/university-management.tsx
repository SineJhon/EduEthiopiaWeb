"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Building2, CircleDashed, Plus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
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

export function UniversityManagement({ initial }: { initial: Result }) {
  const [data, setData] = useState(initial);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addConfirm, setAddConfirm] = useState(false);
  const [addPassword, setAddPassword] = useState("");
  const [managing, setManaging] = useState<University | null>(null);
  const [editName, setEditName] = useState("");
  const [confirmMode, setConfirmMode] = useState<"save" | "activate" | "deactivate" | "delete" | null>(null);
  const [adminPassword, setAdminPassword] = useState("");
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
      const next = (await response.json()) as Result;
      setData(next);
      setManaging((prev) => (prev ? next.items.find((item) => item.id === prev.id) ?? null : null));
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
    if (!addOpen && !managing) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        setAddOpen(false);
        setManaging(null);
        setConfirmMode(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addOpen, managing, busy]);

  function openAddModal() {
    setAddName("");
    setAddConfirm(false);
    setAddPassword("");
    setModalError("");
    setAddOpen(true);
  }

  function closeAddModal() {
    if (busy) return;
    setAddOpen(false);
    setAddName("");
    setAddConfirm(false);
    setAddPassword("");
    setModalError("");
  }

  function openManageModal(row: University) {
    setManaging(row);
    setEditName(row.name);
    setConfirmMode(null);
    setAdminPassword("");
    setModalError("");
  }

  function closeManageModal() {
    if (busy) return;
    setManaging(null);
    setConfirmMode(null);
    setAdminPassword("");
    setModalError("");
  }

  function enterConfirm(mode: "save" | "activate" | "deactivate" | "delete") {
    setModalError("");
    setAdminPassword("");
    setConfirmMode(mode);
  }

  async function createUniversity(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setModalError("");
    setError("");
    const response = await fetch("/api/admin/universities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: null, name: addName, password: addPassword }),
    });
    setBusy(false);
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setModalError(payload?.error?.message ?? "University could not be saved. Check the name for duplicates.");
      return;
    }
    setAddName("");
    setAddConfirm(false);
    setAddPassword("");
    setAddOpen(false);
    setNotice("University added.");
    await load(data.page, search);
  }

  async function submitConfirmedAction(event: React.FormEvent) {
    event.preventDefault();
    if (!managing || !confirmMode) return;
    setBusy(true);
    setModalError("");
    setError("");

    if (confirmMode === "save") {
      const response = await fetch("/api/admin/universities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: managing.id, name: editName, password: adminPassword }),
      });
      setBusy(false);
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        setModalError(payload?.error?.message ?? "University could not be updated.");
        return;
      }
      setConfirmMode(null);
      setAdminPassword("");
      setNotice("University name updated.");
      await load(data.page, search);
      return;
    }

    if (confirmMode === "activate" || confirmMode === "deactivate") {
      const active = confirmMode === "activate";
      const response = await fetch("/api/admin/universities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: managing.id, active, confirm: !active, password: adminPassword }),
      });
      setBusy(false);
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        setModalError(payload?.error?.message ?? "University status could not be updated.");
        return;
      }
      const uniName = managing.name;
      setConfirmMode(null);
      setAdminPassword("");
      setNotice(active ? `${uniName} activated.` : `${uniName} deactivated.`);
      await load(data.page, search);
      return;
    }

    const response = await fetch("/api/admin/universities", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: managing.id, confirm: true, password: adminPassword }),
    });
    setBusy(false);
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setModalError(payload?.error?.message ?? "University could not be deleted.");
      return;
    }
    const uniName = managing.name;
    setConfirmMode(null);
    setAdminPassword("");
    setManaging(null);
    setNotice(`${uniName} deleted.`);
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
                    <button
                      type="button"
                      className="admin-manage-button"
                      onClick={() => openManageModal(row)}
                      aria-label={`Manage ${row.name}`}
                      title={`Manage ${row.name}`}
                    >
                      <SlidersHorizontal size={15} aria-hidden="true" />
                    </button>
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

      {addOpen && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal();
          }}
        >
          <div
            className="admin-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="university-add-title"
          >
            <div className="admin-modal-header">
              <div className="admin-modal-title-wrap">
                <span className="admin-modal-icon" aria-hidden="true">
                  <Building2 size={18} />
                </span>
                <div>
                  <p className="admin-eyebrow">{addConfirm ? "Security verification" : "New record"}</p>
                  <h2 id="university-add-title">{addConfirm ? "Confirm adding university" : "Add university"}</h2>
                </div>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={closeAddModal}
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

            {addConfirm ? (
              <form className="admin-modal-form" onSubmit={(e) => void createUniversity(e)}>
                <p className="admin-confirm-copy">
                  Adding <strong>{addName.trim()}</strong> will make it available in the universities list. Enter your administrator password to confirm.
                </p>
                <label>
                  <span>Administrator password</span>
                  <input
                    type="password"
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoFocus
                    required
                  />
                </label>
                <div className="admin-modal-actions">
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() => {
                      setAddConfirm(false);
                      setAddPassword("");
                      setModalError("");
                    }}
                    disabled={busy}
                  >
                    Back
                  </button>
                  <button type="submit" className="admin-primary-button" disabled={busy}>
                    {busy ? "Verifying…" : "Confirm & add"}
                  </button>
                </div>
              </form>
            ) : (
              <form
                className="admin-modal-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  setModalError("");
                  setAddPassword("");
                  setAddConfirm(true);
                }}
              >
                <label>
                  <span>University name</span>
                  <input
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    minLength={2}
                    maxLength={160}
                    placeholder="e.g. Addis Ababa University"
                    autoFocus
                    required
                  />
                </label>
                <div className="admin-modal-actions">
                  <button type="button" className="admin-secondary-button" onClick={closeAddModal} disabled={busy}>
                    Cancel
                  </button>
                  <button type="submit" className="admin-primary-button" disabled={busy}>
                    Add university
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {managing && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeManageModal();
          }}
        >
          <div
            className="admin-modal-panel"
            role={confirmMode ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby="university-manage-title"
          >
            <div className="admin-modal-header">
              <div className="admin-modal-title-wrap">
                <span
                  className={`admin-modal-icon ${
                    confirmMode === "delete"
                      ? "admin-modal-icon-danger"
                      : confirmMode === "deactivate"
                        ? "admin-modal-icon-warning"
                        : ""
                  }`}
                  aria-hidden="true"
                >
                  {confirmMode === "delete" ? (
                    <Trash2 size={18} />
                  ) : confirmMode === "deactivate" ? (
                    <AlertTriangle size={18} />
                  ) : (
                    <Building2 size={18} />
                  )}
                </span>
                <div>
                    <p className="admin-eyebrow">
                      {confirmMode === "delete"
                        ? "Permanent action"
                        : confirmMode
                          ? "Security verification"
                          : `${managing.student_count} students`}
                    </p>
                    <h2 id="university-manage-title">
                      {confirmMode === "delete"
                        ? "Delete university?"
                        : confirmMode === "deactivate"
                          ? "Deactivate university?"
                          : confirmMode === "activate"
                            ? "Activate university?"
                            : confirmMode === "save"
                              ? "Confirm university update"
                              : managing.name}
                    </h2>
                </div>
              </div>
              <div className="admin-modal-header-actions">
                {!confirmMode && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={managing.active}
                    aria-label={`University status: ${managing.active ? "Active" : "Inactive"}`}
                    className={`admin-switch ${managing.active ? "is-active" : "is-inactive"}`}
                    disabled={busy}
                    onClick={() => enterConfirm(managing.active ? "deactivate" : "activate")}
                  >
                    <span className="admin-switch-track" aria-hidden="true">
                      <span className="admin-switch-thumb" />
                    </span>
                    <span className="admin-switch-label">{managing.active ? "Active" : "Inactive"}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="admin-modal-close"
                  onClick={closeManageModal}
                  aria-label="Close dialog"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            {modalError && (
              <div className="admin-alert admin-alert-error" role="alert">
                {modalError}
              </div>
            )}

            {confirmMode ? (
              <form className="admin-modal-form" onSubmit={(e) => void submitConfirmedAction(e)}>
                <p className="admin-confirm-copy">
                  {confirmMode === "delete" ? (
                    <>
                      You are about to permanently delete <strong>{managing.name}</strong>.
                      Universities with linked students or educational content cannot be deleted.
                    </>
                  ) : confirmMode === "deactivate" ? (
                    <>
                      Deactivating <strong>{managing.name}</strong> will hide it from new student
                      registrations. Existing student profiles will retain this university.
                    </>
                  ) : confirmMode === "activate" ? (
                    <>
                      Activating <strong>{managing.name}</strong> will make it visible for student
                      registration.
                    </>
                  ) : (
                    <>
                      Updating the university name to <strong>{editName.trim()}</strong> affects
                      student profiles and registration options.
                    </>
                  )}
                </p>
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
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() => {
                      setConfirmMode(null);
                      setAdminPassword("");
                      setModalError("");
                    }}
                    disabled={busy}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className={
                      confirmMode === "delete"
                        ? "admin-danger-button"
                        : confirmMode === "deactivate"
                          ? "admin-warning-button"
                          : "admin-primary-button"
                    }
                    disabled={busy}
                  >
                    {busy
                      ? "Verifying…"
                      : confirmMode === "delete"
                        ? "Delete university"
                        : confirmMode === "deactivate"
                          ? "Deactivate"
                          : confirmMode === "activate"
                            ? "Activate"
                            : "Confirm & save"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <form
                  className="admin-modal-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    enterConfirm("save");
                  }}
                >
                  <label>
                    <span>University name</span>
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      minLength={2}
                      maxLength={160}
                      required
                    />
                  </label>
                  <div className="admin-manage-footer">
                    <button
                      type="button"
                      className="admin-secondary-button admin-danger-outline-button"
                      onClick={() => enterConfirm("delete")}
                      disabled={busy}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                    <div className="admin-modal-actions">
                      <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={closeManageModal}
                        disabled={busy}
                      >
                        Close
                      </button>
                      <button type="submit" className="admin-primary-button" disabled={busy}>
                        Save changes
                      </button>
                    </div>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
