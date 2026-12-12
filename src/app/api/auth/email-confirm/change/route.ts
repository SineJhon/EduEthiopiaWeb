import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

function confirmationRedirect() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://eduethiopia.sinejhon.studio";
  return new URL("/auth/confirm", siteUrl).toString();
}

const unavailable = () => Response.json(
  { error: { code: "email_change_unavailable", message: "Email address changes are temporarily unavailable. Please contact support through the website." } },
  { status: 503, headers: { "Cache-Control": "no-store" } },
);

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const currentEmail = String(body?.current_email ?? "").trim().toLowerCase();
  const newEmail = String(body?.new_email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(currentEmail) || !emailPattern.test(newEmail) || currentEmail === newEmail || password.length < 8 || password.length > 128) {
    return Response.json({ error: { code: "validation_error", message: "Check the email address and password, then try again." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publishableKey || !secretKey) return unavailable();

  try {
    const publicClient = createSupabaseClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: passwordError } = await publicClient.auth.signInWithPassword({
      email: currentEmail,
      password,
    });
    // Supabase rejects otherwise-valid credentials for unconfirmed email with this code.
    if (passwordError?.code !== "email_not_confirmed") {
      return Response.json({ error: { code: "account_not_eligible", message: "We could not change this pending account. Check the password and new email address, or sign in if the address is already confirmed." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }

    const admin = createSupabaseClient<Database>(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id,role,email").eq("email", currentEmail).maybeSingle();
    if (profileError || !profile || profile.role !== "student") {
      return Response.json({ error: { code: "account_not_eligible", message: "We could not change this pending account. Check the password and new email address, or sign in if the address is already confirmed." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const { data: authUser, error: authUserError } = await admin.auth.admin.getUserById(profile.id);
    if (authUserError || authUser.user.email?.toLowerCase() !== currentEmail || authUser.user.email_confirmed_at) {
      return Response.json({ error: { code: "account_not_eligible", message: "We could not change this pending account. Check the password and new email address, or sign in if the address is already confirmed." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }

    const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(
      profile.id,
      { email: newEmail, email_confirm: false },
    );
    if (updateError || updated.user.email?.toLowerCase() !== newEmail) {
      return Response.json({ error: { code: "email_change_failed", message: "We could not change that email address. Check that it is not already in use and try again." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }

    const { error: resendError } = await publicClient.auth.resend({
      type: "signup",
      email: newEmail,
      options: { emailRedirectTo: confirmationRedirect() },
    });
    return Response.json({
      ok: true,
      email_updated: true,
      verification_email_requested: !resendError,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return unavailable();
  }
}
