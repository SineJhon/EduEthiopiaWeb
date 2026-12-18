import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <main className="site-state" aria-labelledby="not-found-title">
      <section className="site-state-card site-not-found-card">
        <div className="site-state-mark" aria-hidden="true"><Compass size={22} strokeWidth={1.8} /></div>
        <p className="site-state-eyebrow">404 · Page not found</p>
        <h1 id="not-found-title">Looks like you took a wrong turn</h1>
        <p className="site-state-copy">The page may have moved, or the address may be mistyped. Let’s get you back on track.</p>
        <Link className="site-state-primary" href="/"><ArrowLeft size={16} /> Back to home</Link>
      </section>
    </main>
  );
}
