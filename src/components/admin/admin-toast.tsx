"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export function AdminToastStack({
  error,
  notice,
  onClearError,
  onClearNotice,
}: {
  error: string;
  notice: string;
  onClearError: () => void;
  onClearNotice: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onClearNotice, 5000);
    return () => window.clearTimeout(timer);
  }, [notice, onClearNotice]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(onClearError, 7000);
    return () => window.clearTimeout(timer);
  }, [error, onClearError]);

  if (!error && !notice) return null;

  return (
    <div className="admin-toast-stack" aria-live="polite">
      {error && (
        <div className="admin-toast admin-toast-error" role="alert">
          <span className="admin-toast-icon" aria-hidden="true">
            <AlertCircle size={18} />
          </span>
          <div className="admin-toast-body">
            <strong>Action failed</strong>
            <p>{error}</p>
          </div>
          <button
            type="button"
            className="admin-toast-close"
            onClick={onClearError}
            aria-label="Dismiss error notification"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      {notice && (
        <div className="admin-toast admin-toast-success" role="status">
          <span className="admin-toast-icon" aria-hidden="true">
            <CheckCircle2 size={18} />
          </span>
          <div className="admin-toast-body">
            <strong>Success</strong>
            <p>{notice}</p>
          </div>
          <button
            type="button"
            className="admin-toast-close"
            onClick={onClearNotice}
            aria-label="Dismiss notification"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
