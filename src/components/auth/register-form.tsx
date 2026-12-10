"use client";
import Link from "next/link";
import { useActionState } from "react";
import { registerAction, type AuthFormState } from "@/app/actions/auth";
const empty: AuthFormState = { status: "idle", message: "" };
type UniversityOption = { id: string; name: string };
export function RegisterForm({ universities }: { universities: UniversityOption[] }) {
  const [state, formAction, pending] = useActionState(registerAction, empty);
  return <form action={formAction} className="space-y-4" noValidate>
    <div><label htmlFor="register-name" className="mb-1.5 block text-sm font-medium text-ink">Full name</label><input id="register-name" name="full_name" type="text" autoComplete="name" required minLength={2} maxLength={120} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" /></div>
    <div><label htmlFor="register-email" className="mb-1.5 block text-sm font-medium text-ink">Email</label><input id="register-email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" /></div>
    <div><label htmlFor="register-university" className="mb-1.5 block text-sm font-medium text-ink">University</label><select id="register-university" name="university_id" defaultValue="" required className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600"><option value="" disabled>Select your university</option>{universities.map((university) => <option key={university.id} value={university.id}>{university.name}</option>)}</select></div>
    <div><label htmlFor="register-password" className="mb-1.5 block text-sm font-medium text-ink">Password</label><input id="register-password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} className="w-full rounded-md border border-line bg-white px-3.5 py-3 text-sm text-ink outline-none focus:border-brand-600" /><p className="mt-1.5 text-xs text-muted">Use at least 10 characters.</p></div>
    {state.message && <p className={`text-sm leading-6 ${state.status === "error" ? "text-red-700" : "text-brand-800"}`} role={state.status === "error" ? "alert" : "status"}>{state.message}</p>}
    <button type="submit" disabled={pending} className="w-full rounded-md bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-wait disabled:opacity-60">{pending ? "Creating account…" : "Create account"}</button>
    <p className="text-sm text-muted">Already registered? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Sign in</Link></p>
  </form>;
}