"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";

export default function StudentsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);

  return (
    <main className="admin-content admin-students" aria-labelledby="student-error-title">
      <section className="admin-student-error" role="alert">
        <span className="admin-student-error-icon" aria-hidden="true"><AlertTriangle size={21} /></span>
        <p className="admin-eyebrow">Administration / Students</p>
        <h1 id="student-error-title">The directory needs another moment</h1>
        <p>Student information could not be loaded just now. Try again, or return to the admin overview.</p>
        {error.digest && <p className="admin-student-error-reference">Reference: {error.digest}</p>}
        <div className="admin-student-error-actions">
          <button type="button" onClick={reset}><RefreshCw size={15} /> Try again</button>
          <Link href="/admin"><ArrowLeft size={15} /> Admin overview</Link>
        </div>
      </section>
    </main>
  );
}
