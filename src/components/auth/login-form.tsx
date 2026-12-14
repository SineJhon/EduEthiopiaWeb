"use client";
import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type AuthFormState } from "@/app/actions/auth";
import { useAuthLanguage } from "@/components/auth/auth-language";

const empty: AuthFormState = { status: "idle", message: "" };

const amMessages: Record<string, string> = {
  "Enter a valid administrator email and password.": "ትክክለኛ የአስተዳዳሪ ኢሜይል እና የይለፍ ቃል ያስገቡ።",
  "Unable to sign in with an administrator account.": "በአስተዳዳሪ መለያ መግባት አልተቻለም።",
  "Administrator access could not be verified.": "የአስተዳዳሪ መዳረሻን ማረጋገጥ አልተቻለም።",
  "Administrator sign-in is temporarily unavailable. Please try again.": "የአስተዳዳሪ መግቢያ ለጊዜው አይገኝም። እባክዎ እንደገና ይሞክሩ።",
  "That recovery link is invalid or expired. Request a new administrator link.": "ያ የማስመለሻ አገናኝ ልክ ያልሆነ ወይም ጊዜው ያለፈበት ነው። አዲስ የአስተዳዳሪ አገናኝ ይጠይቁ።",
  "Administrator access is required for the management console.": "ለአስተዳደር ኮንሶሉ የአስተዳዳሪ መዳረሻ ያስፈልጋል።",
};

export function LoginForm({ next = "/dashboard", initialMessage = "" }: { next?: string; initialMessage?: string }) {
  const { lang } = useAuthLanguage();
  const isAm = lang === "am";
  const initial = { ...empty, status: (initialMessage ? "error" : "idle") as AuthFormState["status"], message: initialMessage };
  const [state, formAction, pending] = useActionState(loginAction, initial);
  const displayMessage = state.message ? (isAm ? (amMessages[state.message] ?? state.message) : state.message) : "";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-ink">
          {isAm ? "የአስተዳዳሪ ኢሜይል" : "Administrator email"}
        </label>
        <input id="login-email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" />
      </div>
      <div>
        <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-ink">
          {isAm ? "የይለፍ ቃል" : "Password"}
        </label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" required maxLength={128} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" />
      </div>
      {displayMessage && <p className="text-sm leading-6 text-red-700" role="alert">{displayMessage}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-md bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-60">
        {pending ? (isAm ? "በመግባት ላይ…" : "Signing in…") : (isAm ? "ይግቡ" : "Sign in")}
      </button>
      <div className="flex justify-between gap-3 text-sm">
        <Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">
          {isAm ? "የአስተዳዳሪ የይለፍ ቃል ማስመለስ" : "Administrator recovery"}
        </Link>
      </div>
    </form>
  );
}
