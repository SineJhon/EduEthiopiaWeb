"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

export function AuthThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem themes={["light", "dark"]} storageKey="theme">{children}</ThemeProvider>;
}
