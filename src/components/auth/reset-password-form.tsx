"use client";
import { useActionState } from "react";
import { updatePasswordAction, type AuthFormState } from "@/app/actions/auth";
import { useAuthLanguage } from "@/components/auth/auth-language";

const empty: AuthFormState = { status: "idle", message: "" };

const amMessages: Record<string, string> = {
  "Choose a password between 10 and 128 characters.": "ከ10 እስከ 128 ቁምፊዎች ያለው የይለፍ ቃል ይምረጡ።",
  "The passwords do not match.": "የይለፍ ቃሎቹ አይዛመዱም።",
  "Open the administrator recovery link again to continue.": "ለመቀጠል የአስተዳዳሪ ማስመለሻ አገናኙን እንደገና ይክፈቱ።",
  "Administrator access is required to update this password.": "ይህን የይለፍ ቃል ለማዘመን የአስተዳዳሪ መዳረሻ ያስፈልጋል።",
  "We could not update the password. Reopen the administrator recovery link and try again.": "የይለፍ ቃሉን ማዘመን አልቻልንም። የአስተዳዳሪ ማስመለሻ አገናኙን እንደገና ከፍተው ይሞክሩ።",
  "Password update is temporarily unavailable. Please try again.": "የይለፍ ቃል ማዘመን ለጊዜው አይገኝም። እባክዎ እንደገና ይሞክሩ።",
};

export function ResetPasswordForm() {
  const { lang } = useAuthLanguage();
  const isAm = lang === "am";
  const [state, formAction, pending] = useActionState(updatePasswordAction, empty);
  const displayMessage = state.message ? (isAm ? (amMessages[state.message] ?? state.message) : state.message) : "";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium text-ink">
          {isAm ? "አዲስ የይለፍ ቃል" : "New password"}
        </label>
        <input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" />
      </div>
      <div>
        <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium text-ink">
          {isAm ? "አዲሱን የይለፍ ቃል ያረጋግጡ" : "Confirm new password"}
        </label>
        <input id="confirm-password" name="confirm_password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" />
      </div>
      {displayMessage && (
        <p className={`text-sm leading-6 ${state.status === "error" ? "text-red-700" : "text-brand-800"}`} role={state.status === "error" ? "alert" : "status"}>
          {displayMessage}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded-md bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-60">
        {pending ? (isAm ? "በማዘመን ላይ…" : "Updating…") : (isAm ? "የይለፍ ቃል አዘምን" : "Update password")}
      </button>
    </form>
  );
}
