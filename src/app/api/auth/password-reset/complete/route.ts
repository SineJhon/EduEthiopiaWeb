import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { meetsStudentPasswordPolicy } from "../../../../../lib/auth/password-policy.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function jsonError(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status, headers: NO_STORE });
}

function logCompleteFailure(stage: string, code: string, extra?: Record<string, unknown>) {
  console.warn("[password-reset/complete]", { stage, code, ...extra });
}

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
  if (typeof accessToken !== "string" || accessToken.length < 40 || accessToken.length > 8192) {
    logCompleteFailure("request_validation", "missing_recovery_session");
    return jsonError("missing_recovery_session", "The recovery session is missing or invalid.", 400);
  }
  if (typeof password !== "string" || !meetsStudentPasswordPolicy(password)) {
    logCompleteFailure("request_validation", "weak_password");
    return jsonError("weak_password", "Your new password does not meet the password requirements.", 400);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    logCompleteFailure("config", "unavailable");
    return jsonError("unavailable", "Password recovery is temporarily unavailable.", 503);
  }
  try {
    const supabase = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user?.id) {
      logCompleteFailure("get_user", "invalid_recovery_session", { supabaseStatus: error?.status ?? null });
      return jsonError("invalid_recovery_session", "The recovery link is invalid or expired.", 400);
    }
    if (!hasRecoveryMethod(accessToken)) {
      logCompleteFailure("amr_check", "forbidden");
      return jsonError("forbidden", "A verified recovery link is required to update this password.", 403);
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    if (profileError || profile?.role !== "student") {
      logCompleteFailure("profile_check", "forbidden", { hasProfileError: Boolean(profileError) });
      return jsonError("forbidden", "Student password recovery is available in the Android app.", 403);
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
    if (!updated.ok) {
      const payload = await updated.json().catch(() => null) as {
        error_code?: unknown;
        code?: unknown;
        msg?: unknown;
        message?: unknown;
      } | null;
      const headerCode = updated.headers.get("x-sb-error-code");
      const rawCode = typeof payload?.error_code === "string"
        ? payload.error_code
        : typeof payload?.code === "string"
          ? payload.code
          : headerCode;
      const rawMessage = typeof payload?.msg === "string"
        ? payload.msg
        : typeof payload?.message === "string"
          ? payload.message
          : "";
      const lower = rawMessage.toLowerCase();

      if (rawCode === "same_password" || lower.includes("different from the old password") || lower.includes("same password")) {
        logCompleteFailure("update_user", "same_password", { supabaseCode: rawCode ?? null, supabaseStatus: updated.status });
        return jsonError("same_password", "You cannot reuse your current password. Please choose a different password.", 400);
      }
      if (rawCode === "weak_password" || lower.includes("weak") || lower.includes("password should")) {
        logCompleteFailure("update_user", "weak_password", { supabaseCode: rawCode ?? null, supabaseStatus: updated.status });
        return jsonError("weak_password", "Your new password does not meet the password requirements.", 400);
      }
      if (updated.status === 429 || rawCode === "over_request_rate_limit") {
        logCompleteFailure("update_user", "rate_limited", { supabaseCode: rawCode ?? null, supabaseStatus: updated.status });
        return jsonError("rate_limited", "Too many password reset attempts. Please wait before trying again.", 429);
      }
      if (updated.status === 401 || updated.status === 403 || rawCode === "session_not_found" || rawCode === "bad_jwt" || rawCode === "invalid_jwt" || rawCode === "otp_expired") {
        logCompleteFailure("update_user", "invalid_recovery_session", { supabaseCode: rawCode ?? null, supabaseStatus: updated.status });
        return jsonError("invalid_recovery_session", "The recovery session is missing or invalid.", 400);
      }
      if (updated.status >= 500) {
        logCompleteFailure("update_user", "unavailable", { supabaseCode: rawCode ?? null, supabaseStatus: updated.status });
        return jsonError("unavailable", "Password recovery is temporarily unavailable. Please try again later.", 503);
      }
      logCompleteFailure("update_user", "update_failed", { supabaseCode: rawCode ?? null, supabaseStatus: updated.status });
      return jsonError("update_failed", "The password could not be updated.", 400);
    }
    return Response.json({ ok: true, message: "Password updated. Sign in with the new password." }, { headers: NO_STORE });
  } catch {
    logCompleteFailure("exception", "unavailable");
    return jsonError("unavailable", "Password recovery is temporarily unavailable.", 503);
  }
}
