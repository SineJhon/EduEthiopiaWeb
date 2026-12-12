import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";

export function HeroSection() {
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:py-24" aria-labelledby="hero-title">
      <div>
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-brand-700"><span className="size-2 rounded-full bg-brand-500" /> A study companion for university life</p>
        <h1 id="hero-title" className="mt-6 max-w-2xl font-display text-5xl font-semibold leading-[1.06] tracking-[-0.045em] text-ink sm:text-6xl lg:text-[4.25rem]">Your University Journey, <span className="text-brand-700">Better Supported.</span></h1>
        <p className="mt-6 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">Access learning materials, practice questions, examination resources and intelligent study support in one platform.</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/register" className="inline-flex items-center gap-2 rounded-md bg-brand-700 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">Android student app <ArrowUpRight size={17} aria-hidden="true" /></Link>
          <Link href="#resources" className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-brand-500 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">Explore Learning <ArrowDown size={16} aria-hidden="true" /></Link>
        </div>
        <p className="mt-8 border-l-2 border-brand-500 pl-4 text-sm text-muted" lang="am">ከተማሪዎች ጋር፣ ለተማሪዎች</p>
      </div>

      <figure className="relative mx-auto w-full max-w-xl" aria-labelledby="hero-visual-caption">
        <div className="overflow-hidden border border-brand-100 bg-[#edf2ec] p-5 sm:p-8">
          <svg className="h-auto w-full" viewBox="0 0 600 470" role="img" aria-labelledby="study-visual-title study-visual-description">
            <title id="study-visual-title">An open book in front of a university building</title>
            <desc id="study-visual-description">A simple green line illustration representing study materials and university learning.</desc>
            <path d="M0 404H600" fill="none" stroke="#cbd9ce" strokeWidth="2" />
            <path d="M101 401V195h398v206M128 401V224h344v177M155 401V249h50v152m29 0V249h50v152m30 0V249h50v152m29 0V249h50v152" fill="none" stroke="#6b9578" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="m286 196 14-45 14 45M261 196h78M286 151h28M300 136v15" fill="none" stroke="#105d45" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M178 220h244M178 232h244" fill="none" stroke="#b2c9b7" strokeWidth="3" />
            <path d="M128 401c51-36 113-39 172-5 59-34 121-31 172 5v-90c-53-31-116-31-172 2-56-33-119-33-172-2z" fill="#fff" stroke="#105d45" strokeWidth="5" strokeLinejoin="round" />
            <path d="M300 313v83m-144-75c45-23 91-19 132 5m-132 17c43-20 88-17 132 5m168-27c-45-23-91-19-132 5m132 17c-43-20-88-17-132 5" fill="none" stroke="#a5c1aa" strokeWidth="4" strokeLinecap="round" />
            <path d="M83 119h49m-24-24v49m386 15 30 30m0-30-30 30" fill="none" stroke="#4b8c63" strokeWidth="4" strokeLinecap="round" />
            <circle cx="476" cy="103" r="8" fill="#d5a650" />
            <circle cx="99" cy="292" r="6" fill="#d5a650" />
          </svg>
        </div>
        <figcaption id="hero-visual-caption" className="mt-3 flex items-center justify-between gap-4 text-xs text-muted"><span>Resources for the work ahead.</span><span className="font-semibold text-brand-700">Learn · Practice · Grow</span></figcaption>
      </figure>
    </section>
  );
}