"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = { status: "idle" | "error" | "success"; message: string };
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const failed = (message: string): AuthFormState => ({ status: "error", message });
const validEmail = (email: string) => email.length <= 254 && emailPattern.test(email);

function safeAdminDestination(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || value.includes(String.fromCharCode(92)) || value.startsWith("//")) return "/admin";
  return value === "/admin" || value.startsWith("/admin/") ? value : "/admin";
}

export async function loginAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeAdminDestination(formData.get("next"));
  if (!validEmail(email) || !password || password.length > 128) return failed("Enter a valid administrator email and password.");
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return failed("Unable to sign in with an administrator account.");
    const { data: claims, error: claimsError } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (claimsError || typeof userId !== "string") {
      await supabase.auth.signOut();
      return failed("Administrator access could not be verified.");
    }
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (profileError || profile?.role !== "admin") {
      await supabase.auth.signOut();
      return failed("Unable to sign in with an administrator account.");
    }
  } catch {
    return failed("Administrator sign-in is temporarily unavailable. Please try again.");
  }
  redirect(next);
}

export async function requestPasswordResetAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!validEmail(email)) return failed("Enter a valid email address.");
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() + "/auth/callback?next=%2Freset-password" });
    if (error) return failed("We could not submit the recovery request. Please try again later.");
    return { status: "success", message: "If this is an administrator account, check its email for recovery instructions." };
  } catch {
    return failed("Administrator recovery is temporarily unavailable. Please try again.");
  }
}

export async function updatePasswordAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirm_password") ?? "");
  if (password.length < 10 || password.length > 128) return failed("Choose a password between 10 and 128 characters.");
  if (password !== confirmation) return failed("The passwords do not match.");
  try {
    const supabase = await createClient();
    const { data, error: claimsError } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (claimsError || typeof userId !== "string") return failed("Open the administrator recovery link again to continue.");
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (profileError || profile?.role !== "admin") return failed("Administrator access is required to update this password.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return failed("We could not update the password. Reopen the administrator recovery link and try again.");
  } catch {
    return failed("Password update is temporarily unavailable. Please try again.");
  }
  redirect("/admin");
}

export async function logoutAction() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } finally {
    redirect("/");
  }
}
