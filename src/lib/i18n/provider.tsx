"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

export type SiteLanguage = "en" | "am";
const LanguageContext = createContext<{ lang: SiteLanguage; toggleLanguage: () => void }>({ lang: "en", toggleLanguage: () => {} });
const languageChangeEvent = "eduethiopia-language-change";
let fallbackLanguage: SiteLanguage = "en";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(languageChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(languageChangeEvent, onChange);
  };
}

function getLanguageSnapshot(): SiteLanguage {
  try {
    const stored = localStorage.getItem("lang");
    if (stored === "am" || stored === "en") fallbackLanguage = stored;
    return fallbackLanguage;
  } catch {
    return fallbackLanguage;
  }
}

function getServerLanguageSnapshot(): SiteLanguage {
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, getLanguageSnapshot, getServerLanguageSnapshot);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function toggleLanguage() {
    const selected: SiteLanguage = lang === "en" ? "am" : "en";
    fallbackLanguage = selected;
    document.documentElement.lang = selected;
    try {
      localStorage.setItem("lang", selected);
    } catch { /* Storage may be unavailable. */ }
    window.dispatchEvent(new Event(languageChangeEvent));
  }

  return <LanguageContext.Provider value={{ lang, toggleLanguage }}>{children}</LanguageContext.Provider>;
}

export function useI18n() { return useContext(LanguageContext); }
