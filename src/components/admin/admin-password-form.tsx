"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Circle, Eye, EyeOff, KeyRound, X } from "lucide-react";
import { AdminToastStack } from "@/components/admin/admin-toast";

function PasswordInput({
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  autoFocus,
  minLength,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  autoComplete: string;
  placeholder?: string;
  autoFocus?: boolean;
  minLength?: number;
  maxLength?: number;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label>
      <span>{label}</span>
      <div className="admin-password-input-wrap">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          minLength={minLength}
          maxLength={maxLength}
          required
        />
        <button
          type="button"
          className="admin-password-eye"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          title={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
    </label>
  );
}

export function AdminPasswordButton() {
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy]);

  const hasMinLength = newPassword.length >= 8;
  const hasNumber = /\d/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const allRulesMet = hasMinLength && hasNumber && hasSpecial;
  const strengthScore = [hasMinLength, hasNumber, hasSpecial].filter(Boolean).length;
  const hasMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const hasMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  function openModal() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setModalError("");
    setOpen(true);
  }

  function closeModal() {
    if (busy) return;
    setOpen(false);
    setModalError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setModalError("");
    setNotice("");

    if (!allRulesMet) {
      setModalError("New password must meet all strength requirements.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setModalError("New password and confirmation do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setModalError(body.error?.message ?? "Password could not be updated.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOpen(false);
      setNotice("Password updated successfully.");
    } catch {
      setModalError("Password could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AdminToastStack
        error=""
        notice={notice}
        onClearError={() => {}}
        onClearNotice={() => setNotice("")}
      />
      <button type="button" className="admin-add-button" onClick={openModal}>
        <KeyRound size={15} aria-hidden="true" />
        <span>Change password</span>
      </button>

      {open && (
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
            aria-labelledby="admin-password-modal-title"
          >
            <div className="admin-modal-header">
              <div className="admin-modal-title-wrap">
                <span className="admin-modal-icon" aria-hidden="true">
                  <KeyRound size={18} />
                </span>
                <div>
                  <p className="admin-eyebrow">Account security</p>
                  <h2 id="admin-password-modal-title">Change password</h2>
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

            <form className="admin-modal-form" onSubmit={(e) => void handleSubmit(e)}>
              <PasswordInput
                label="Current password"
                value={currentPassword}
                onChange={setCurrentPassword}
                autoComplete="current-password"
                autoFocus
              />

              <PasswordInput
                label="New password"
                value={newPassword}
                onChange={setNewPassword}
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                placeholder="At least 8 characters"
              />

              <div className="admin-password-strength" aria-live="polite">
                <div className="admin-password-meter">
                  <div className="admin-password-bars">
                    <span className={strengthScore >= 1 ? `is-level-${strengthScore}` : ""} />
                    <span className={strengthScore >= 2 ? `is-level-${strengthScore}` : ""} />
                    <span className={strengthScore >= 3 ? `is-level-${strengthScore}` : ""} />
                  </div>
                  <span className={`admin-password-strength-label is-level-${strengthScore}`}>
                    {newPassword.length === 0
                      ? "Password strength"
                      : strengthScore === 3
                        ? "Strong"
                        : strengthScore === 2
                          ? "Medium"
                          : "Weak"}
                  </span>
                </div>
                <ul className="admin-password-rules">
                  <li className={hasMinLength ? "is-met" : ""}>
                    {hasMinLength ? <Check size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
                    <span>At least 8 characters</span>
                  </li>
                  <li className={hasNumber ? "is-met" : ""}>
                    {hasNumber ? <Check size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
                    <span>At least 1 number</span>
                  </li>
                  <li className={hasSpecial ? "is-met" : ""}>
                    {hasSpecial ? <Check size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
                    <span>At least 1 special character</span>
                  </li>
                </ul>
              </div>

              <div className="admin-password-confirm-group">
                <PasswordInput
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                />
                {hasMismatch && (
                  <p className="admin-password-feedback is-mismatch" role="status">
                    New passwords do not match.
                  </p>
                )}
                {hasMatch && (
                  <p className="admin-password-feedback is-match" role="status">
                    Passwords match.
                  </p>
                )}
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={closeModal}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-primary-button"
                  disabled={busy || !allRulesMet || hasMismatch || !currentPassword || !confirmPassword}
                >
                  {busy ? "Updating…" : "Update password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
