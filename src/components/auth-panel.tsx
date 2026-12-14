"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AuthLanguageProvider, useAuthLanguage } from "@/components/auth/auth-language";

type BilingualText = { en: string; am: string };

type Props = {
  eyebrow: string | BilingualText;
  title: string | BilingualText;
  description: string | BilingualText;
  note: string | BilingualText;
  children?: ReactNode;
  footer?: ReactNode;
  footerText?: BilingualText;
  footerHref?: string;
};

function pick(value: string | BilingualText | undefined, lang: "en" | "am") {
  if (!value) return "";
  return typeof value === "string" ? value : value[lang];
}

function AuthPanelInner({ eyebrow, title, description, note, children, footer, footerText, footerHref }: Props) {
  const { lang, toggleLang } = useAuthLanguage();
  const isAm = lang === "am";
  const resolvedEyebrow = pick(eyebrow, lang);
  const resolvedTitle = pick(title, lang);
  const resolvedDescription = pick(description, lang);
  const resolvedNote = pick(note, lang);

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 place-items-center px-5 py-12 sm:px-8 sm:py-16">
      <section className="grid w-full overflow-hidden rounded-3xl border border-line bg-white shadow-soft md:grid-cols-[0.85fr_1.15fr]">
        <div className="hidden flex-col justify-between bg-brand-800 p-10 text-white md:flex">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-white/65">{resolvedEyebrow}</p>
            <h1 className="mt-6 max-w-sm font-display text-4xl font-semibold leading-tight">
              {isAm ? "መማር በአንድ ጥሩ እርምጃ ያድጋል።" : "Learning grows one good step at a time."}
            </h1>
          </div>
          <p className="max-w-xs text-sm leading-6 text-white/70">
            {isAm ? "ለኢትዮጵያ ዩኒቨርሲቲ ተማሪዎች ዕለታዊ ጥናት እና ዓላማ የተዘጋጀ።" : "Made for the ambitions and everyday study life of Ethiopian university students."}
          </p>
        </div>
        <div className="p-6 sm:p-10 lg:p-14">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700 md:hidden">EduEthiopia</p>
              <p className="hidden text-xs font-bold uppercase tracking-[0.18em] text-brand-700 md:block">{resolvedEyebrow}</p>
            </div>
            <button
              type="button"
              onClick={toggleLang}
              aria-label={isAm ? "Switch to English" : "ወደ አማርኛ ቀይር"}
              className="rounded-full border border-[#c5a46d] bg-[#f5f2e9] px-3 py-1 text-xs font-bold text-[#153d32] transition-colors hover:bg-[#ece6d5]"
            >
              {isAm ? "English" : "አማርኛ"}
            </button>
          </div>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{resolvedTitle}</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">{resolvedDescription}</p>
          {resolvedNote && (
            <div className="mt-6 rounded-lg border border-brand-100 bg-brand-50 p-4 text-sm leading-6 text-brand-900" role="status">
              {resolvedNote}
            </div>
          )}
          {children && <div className="mt-7">{children}</div>}
          <div className="mt-7">
            {footerText && footerHref ? (
              <Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" href={footerHref}>
                {footerText[lang]}
              </Link>
            ) : footer ?? (
              <Link className="font-semibold text-brand-700 hover:text-brand-900" href="/">
                {isAm ? "ወደ መነሻ ተመለስ" : "Back to home"}
              </Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export function AuthPanel(props: Props) {
  return (
    <AuthLanguageProvider>
      <AuthPanelInner {...props} />
    </AuthLanguageProvider>
  );
}
