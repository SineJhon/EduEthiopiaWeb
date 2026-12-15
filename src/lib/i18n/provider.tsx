"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type SiteLanguage = "en" | "am";
const LanguageContext = createContext<{ lang: SiteLanguage; toggleLanguage: () => void }>({ lang: "en", toggleLanguage: () => {} });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<SiteLanguage>("en");

  useEffect(() => {
    try {
      const stored = localStorage.getItem("lang");
      const selected = stored === "am" || stored === "en" ? stored : "en";
      setLang(selected);
      document.documentElement.lang = selected;
    } catch { /* Storage may be unavailable. */ }
  }, []);

  function toggleLanguage() {
    const selected: SiteLanguage = lang === "en" ? "am" : "en";
    setLang(selected);
    document.documentElement.lang = selected;
    try { localStorage.setItem("lang", selected); } catch { /* Storage may be unavailable. */ }
  }

  return <LanguageContext.Provider value={{ lang, toggleLanguage }}>{children}</LanguageContext.Provider>;
}

export function useI18n() { return useContext(LanguageContext); }
