"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = { status: "idle" | "error" | "success"; message: string };
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const failed = (message: string): AuthFormState => ({ status: "error", message });
const validEmail = (email: string) => email.length <= 254 && emailPattern.test(email);

function safeNext(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/dashboard";
  return value;
}

export async function loginAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  if (!validEmail(email) || !password || password.length > 128) return failed("Enter a valid email and password.");
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.message.toLowerCase().includes("email not confirmed")) return failed("Confirm your email before signing in.");
      return failed("Email or password is incorrect.");
    }
  } catch {
    return failed("Sign-in is temporarily unavailable. Please try again.");
  }
  redirect(next);
}

export async function registerAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const universityId = String(formData.get("university_id") ?? "");
  if (fullName.length < 2 || fullName.length > 120) return failed("Enter a full name between 2 and 120 characters.");
  if (!validEmail(email)) return failed("Enter a valid email address.");
  if (password.length < 10 || password.length > 128) return failed("Choose a password between 10 and 128 characters.");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(universityId)) return failed("Select a university from the list.");

  let confirmationRequired = false;
  try {
    const supabase = await createClient();
    const { data: university, error: catalogError } = await supabase.from("universities").select("id").eq("id", universityId).eq("active", true).maybeSingle();
    if (catalogError) return failed("Registration is not ready yet. Apply the reviewed database migration, then try again.");
    if (!university) return failed("That university is not available. Refresh the page and choose another.");

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, university_id: university.id }, emailRedirectTo: `${siteUrl()}/auth/callback?next=%2Fdashboard` },
    });
    if (error) return failed("We could not create the account. Check the details or try signing in.");
    if (data.session) redirect("/dashboard");
    confirmationRequired = true;
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    return failed("Registration is temporarily unavailable. Please try again.");
  }
  return confirmationRequired
    ? { status: "success", message: "Registration was accepted. If email confirmation is enabled, use the confirmation link to finish setting up your account." }
    : failed("Registration did not complete. Please try again.");
}

export async function requestPasswordResetAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!validEmail(email)) return failed("Enter a valid email address.");
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/callback?next=%2Freset-password` });
    if (error) return failed("We could not submit the recovery request. Please try again later.");
    return { status: "success", message: "If an account matches, Supabase accepted the recovery request. Check your inbox for next steps." };
  } catch {
    return failed("Password recovery is temporarily unavailable. Please try again.");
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
    if (claimsError || !data?.claims?.sub) return failed("Open the password recovery link again to continue.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return failed("We could not update the password. Reopen the recovery link and try again.");
  } catch {
    return failed("Password update is temporarily unavailable. Please try again.");
  }
  redirect("/dashboard");
}

export async function logoutAction() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } finally {
    redirect("/");
  }
}