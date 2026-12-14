"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

export type SiteLang = "en" | "am";

type LanguageContextValue = {
  lang: SiteLang;
  toggleLang: () => void;
};

const LANG_EVENT = "eduethiopia-lang-change";

const AuthLanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  toggleLang: () => {},
});

function readStoredLanguage(): SiteLang {
  try {
    const saved = window.localStorage.getItem("eduethiopia_lang");
    if (saved === "am" || saved === "en") return saved;
    if (/(?:^|;\s*)eduethiopia_lang=am(?:;|$)/.test(document.cookie)) return "am";
  } catch {
    // Ignore storage access failures.
  }
  return "en";
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(LANG_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(LANG_EVENT, callback);
  };
}

export function AuthLanguageProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, readStoredLanguage, (): SiteLang => "en");

  const toggleLang = () => {
    const next: SiteLang = readStoredLanguage() === "am" ? "en" : "am";
    try {
      window.localStorage.setItem("eduethiopia_lang", next);
      document.cookie = `eduethiopia_lang=${next};path=/;max-age=31536000;SameSite=Lax`;
      window.dispatchEvent(new Event(LANG_EVENT));
    } catch {
      // Ignore storage access failures.
    }
  };

  return (
    <AuthLanguageContext.Provider value={{ lang, toggleLang }}>
      {children}
    </AuthLanguageContext.Provider>
  );
}

export function useAuthLanguage() {
  return useContext(AuthLanguageContext);
}
