"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="site-state" aria-labelledby="page-error-title">
      <section className="site-state-card" role="alert">
        <div className="site-state-mark site-state-mark-error" aria-hidden="true"><AlertTriangle size={22} strokeWidth={1.8} /></div>
        <p className="site-state-eyebrow">A small setback</p>
        <h1 id="page-error-title">This page didn’t load</h1>
        <p className="site-state-copy">Something interrupted the page. Your place is safe; try again when you’re ready.</p>
        <div className="site-state-actions">
          <button className="site-state-primary" type="button" onClick={reset}><RefreshCw size={16} /> Try again</button>
          <Link className="site-state-secondary" href="/"><ArrowLeft size={16} /> Back to home</Link>
        </div>
      </section>
    </main>
  );
}
