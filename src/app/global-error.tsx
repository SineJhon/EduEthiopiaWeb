"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import "./globals.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <main className="site-state" aria-labelledby="global-error-title">
          <section className="site-state-card" role="alert">
            <div className="site-state-mark site-state-mark-error" aria-hidden="true"><AlertTriangle size={22} strokeWidth={1.8} /></div>
            <p className="site-state-eyebrow">We hit an unexpected problem</p>
            <h1 id="global-error-title">EduEthiopia needs a moment</h1>
            <p className="site-state-copy">The page stopped responding. Please try again to continue.</p>
            <button className="site-state-primary" type="button" onClick={reset}><RefreshCw size={16} /> Try again</button>
          </section>
        </main>
      </body>
    </html>
  );
}
