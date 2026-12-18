import { BookOpen, Sparkles } from "lucide-react";

export default function Loading() {
  return (
    <main className="site-state" aria-busy="true" aria-label="Loading page">
      <section className="site-state-card site-loading-card">
        <div className="site-state-mark" aria-hidden="true"><BookOpen size={22} strokeWidth={1.8} /></div>
        <p className="site-state-eyebrow"><Sparkles size={14} /> A little patience</p>
        <h1>Getting things ready</h1>
        <p className="site-state-copy">We’re preparing your next step. This should only take a moment.</p>
        <div className="site-loading-progress" role="status" aria-label="Loading">
          <span /><span /><span />
          <span className="site-sr-only">Loading your page</span>
        </div>
      </section>
    </main>
  );
}
