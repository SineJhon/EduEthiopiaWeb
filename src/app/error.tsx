"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="mx-auto grid w-full max-w-3xl flex-1 place-items-center px-5 py-20 text-center"><section><p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">Something went wrong</p><h1 className="mt-3 font-display text-3xl font-semibold text-ink">We couldn’t load this page.</h1><p className="mt-3 text-sm text-muted">Please try again. If the problem continues, come back in a little while.</p><button className="mt-6 rounded-xl bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800" onClick={() => reset()}>Try again</button></section></main>;
}