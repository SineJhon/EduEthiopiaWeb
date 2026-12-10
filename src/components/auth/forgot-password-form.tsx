"use client";
import { useActionState } from "react";
import { requestPasswordResetAction, type AuthFormState } from "@/app/actions/auth";
const empty: AuthFormState = { status: "idle", message: "" };
export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, empty);
  return <form action={formAction} className="space-y-4" noValidate>
    <div><label htmlFor="recovery-email" className="mb-1.5 block text-sm font-medium text-ink">Email</label><input id="recovery-email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" /></div>
    {state.message && <p className={`text-sm leading-6 ${state.status === "error" ? "text-red-700" : "text-brand-800"}`} role={state.status === "error" ? "alert" : "status"}>{state.message}</p>}
    <button type="submit" disabled={pending} className="w-full rounded-md bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-60">{pending ? "Requesting…" : "Request recovery"}</button>
  </form>;
}