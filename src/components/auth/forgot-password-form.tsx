"use client";
import { useActionState } from "react";
import { requestPasswordResetAction, type AuthFormState } from "@/app/actions/auth";
import { useAuthLanguage } from "@/components/auth/auth-language";

const empty: AuthFormState = { status: "idle", message: "" };

const amMessages: Record<string, string> = {
  "Enter a valid email address.": "ትክክለኛ የኢሜይል አድራሻ ያስገቡ።",
  "We could not submit the recovery request. Please try again later.": "የማስመለሻ ጥያቄውን መላክ አልቻልንም። እባክዎ ቆይተው እንደገና ይሞክሩ።",
  "If this is an administrator account, check its email for recovery instructions.": "ይህ የአስተዳዳሪ መለያ ከሆነ፣ የማስመለሻ መመሪያዎችን ለማግኘት ኢሜይሉን ያረጋግጡ።",
  "Administrator recovery is temporarily unavailable. Please try again.": "የአስተዳዳሪ ማስመለሻ ለጊዜው አይገኝም። እባክዎ እንደገና ይሞክሩ።",
};

export function ForgotPasswordForm() {
  const { lang } = useAuthLanguage();
  const isAm = lang === "am";
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, empty);
  const displayMessage = state.message ? (isAm ? (amMessages[state.message] ?? state.message) : state.message) : "";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label htmlFor="recovery-email" className="mb-1.5 block text-sm font-medium text-ink">
          {isAm ? "ኢሜይል" : "Email"}
        </label>
        <input id="recovery-email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" />
      </div>
      {displayMessage && (
        <p className={`text-sm leading-6 ${state.status === "error" ? "text-red-700" : "text-brand-800"}`} role={state.status === "error" ? "alert" : "status"}>
          {displayMessage}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded-md bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-60">
        {pending ? (isAm ? "በመጠየቅ ላይ…" : "Requesting…") : (isAm ? "ማስመለሻ ጠይቅ" : "Request recovery")}
      </button>
    </form>
  );
}
