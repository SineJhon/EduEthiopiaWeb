import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function JoinSection() {
  return (
    <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20" aria-labelledby="join-title">
      <div className="flex flex-col gap-7 border-l-4 border-brand-500 bg-white px-6 py-8 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-10">
        <div><p className="text-xs font-bold uppercase tracking-[0.19em] text-brand-700">Take your next step</p><h2 id="join-title" className="mt-3 max-w-2xl font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Build a steadier study routine with EduEthiopia.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-muted">The new website is taking shape. Student registration will be available in a future phase.</p></div>
        <Link href="/register" className="inline-flex w-fit shrink-0 items-center gap-2 rounded-md bg-brand-700 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">Use the Android app <ArrowUpRight size={17} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}