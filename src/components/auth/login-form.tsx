"use client";
import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type AuthFormState } from "@/app/actions/auth";
const empty: AuthFormState = { status: "idle", message: "" };
export function LoginForm({ next = "/dashboard", initialMessage = "" }: { next?: string; initialMessage?: string }) {
  const initial = { ...empty, status: (initialMessage ? "error" : "idle") as AuthFormState["status"], message: initialMessage };
  const [state, formAction, pending] = useActionState(loginAction, initial);
  return <form action={formAction} className="space-y-4" noValidate>
    <input type="hidden" name="next" value={next} />
    <div><label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-ink">Email</label><input id="login-email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" /></div>
    <div><label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-ink">Password</label><input id="login-password" name="password" type="password" autoComplete="current-password" required maxLength={128} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" /></div>
    {state.message && <p className="text-sm leading-6 text-red-700" role="alert">{state.message}</p>}
    <button type="submit" disabled={pending} className="w-full rounded-md bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-60">{pending ? "Signing in…" : "Sign in"}</button>
    <div className="flex justify-between gap-3 text-sm"><Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">Forgot password?</Link><Link href="/register" className="font-medium text-brand-700 hover:underline">Create an account</Link></div>
  </form>;
}