import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { meetsStudentPasswordPolicy } from "../../../../../lib/auth/password-policy.ts";

function hasRecoveryMethod(accessToken: string) {
  try {
    const encodedClaims = accessToken.split(".")[1];
    if (!encodedClaims) return false;
    const claims = JSON.parse(Buffer.from(encodedClaims, "base64url").toString("utf8")) as {
      amr?: Array<{ method?: string }>;
    };
    // getUser verifies the signed token before this claim is trusted.
    // verifyOtp(type: "recovery") issues "otp" (or "recovery"), while password logins issue "password".
    return Array.isArray(claims.amr)
      && claims.amr.some((method) => method.method === "recovery" || method.method === "otp");
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const accessToken = body?.recovery_access_token;
  const password = body?.password;
  if (typeof accessToken !== "string" || accessToken.length < 40 || accessToken.length > 8192 || typeof password !== "string" || !meetsStudentPasswordPolicy(password)) {
    return Response.json({ error: { code: "validation_error", message: "The recovery session or password is invalid." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  try {
    const supabase = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user?.id) {
      return Response.json({ error: { code: "invalid_recovery", message: "The recovery link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    if (!hasRecoveryMethod(accessToken)) {
      return Response.json({ error: { code: "forbidden", message: "A verified recovery link is required to update this password." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    if (profileError || profile?.role !== "student") {
      return Response.json({ error: { code: "forbidden", message: "Student password recovery is available in the Android app." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const updated = await fetch(url + "/auth/v1/user", {
      method: "PUT",
      headers: {
        apikey: key,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
      cache: "no-store",
    });
    if (!updated.ok) return Response.json({ error: { code: "update_failed", message: "The password could not be updated." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    return Response.json({ ok: true, message: "Password updated. Sign in with the new password." }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
