import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function jsonError(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status, headers: NO_STORE });
}

function logVerifyFailure(stage: string, code: string, extra?: Record<string, unknown>) {
  console.warn("[password-reset/verify]", { stage, code, ...extra });
}

function hasRecoveryMethod(accessToken: string) {
  try {
    const encodedClaims = accessToken.split(".")[1];
    if (!encodedClaims) return false;
    const claims = JSON.parse(Buffer.from(encodedClaims, "base64url").toString("utf8")) as {
      amr?: Array<{ method?: string }>;
    };
    // Supabase verifyOtp(type: "recovery") issues JWTs with amr method "otp"
    // (or "recovery" in some flows), whereas ordinary password logins use "password".
    // getUser verifies the signed token before this claim is trusted.
    return Array.isArray(claims.amr)
      && claims.amr.some((method) => method.method === "recovery" || method.method === "otp");
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (body?.type !== undefined && body.type !== "recovery") {
    logVerifyFailure("request_validation", "wrong_otp_type");
    return jsonError("wrong_otp_type", "This recovery link has the wrong verification type.", 400);
  }
  const tokenHash = body?.token_hash;
  if (typeof tokenHash !== "string" || tokenHash.length < 20 || tokenHash.length > 2048 || /\s/.test(tokenHash)) {
    logVerifyFailure("request_validation", "malformed_recovery_token");
    return jsonError("malformed_recovery_token", "The recovery link is malformed or invalid.", 400);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    logVerifyFailure("config", "supabase_config_mismatch", { missingUrl: !url, missingKey: !key });
    return jsonError("supabase_config_mismatch", "Password recovery is temporarily unavailable.", 503);
  }

  try {
    const supabase = createSupabaseClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    if (error) {
      const rawError = error as { code?: string; error_code?: string; status?: number; message: string };
      const supabaseCode = rawError.code ?? rawError.error_code ?? null;
      const supabaseStatus = error.status ?? null;
      const msgLower = error.message.toLowerCase();
      if (supabaseStatus === 429 || supabaseCode === "over_request_rate_limit") {
        logVerifyFailure("verify_otp", "rate_limited", { supabaseCode, supabaseStatus });
        return jsonError("rate_limited", "Too many recovery attempts. Please wait before trying again.", 429);
      }
      if (supabaseStatus === 401 || msgLower.includes("invalid api key") || msgLower.includes("apikey")) {
        logVerifyFailure("verify_otp", "supabase_config_mismatch", { supabaseCode, supabaseStatus });
        return jsonError("supabase_config_mismatch", "Password recovery is temporarily unavailable.", 503);
      }
      let code = "invalid_recovery_token";
      if (msgLower.includes("not found") || msgLower.includes("already")) {
        code = "recovery_token_already_used";
      } else if (supabaseCode === "otp_expired" && msgLower.includes("expired") && !msgLower.includes("invalid")) {
        code = "recovery_token_expired";
      } else if (supabaseCode === "otp_expired" || msgLower.includes("expired")) {
        code = "recovery_token_expired_or_used";
      }
      logVerifyFailure("verify_otp", code, { supabaseCode, supabaseStatus });
      return jsonError(code, "The recovery link is invalid or expired.", 400);
    }

    const session = data.session;
    if (!session?.access_token || !data.user?.id) {
      logVerifyFailure("session_check", "missing_recovery_session");
      return jsonError("missing_recovery_session", "The recovery session is missing or invalid.", 400);
    }

    const accessToken = session.access_token;
    const { data: verifiedUser, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError || verifiedUser.user?.id !== data.user.id) {
      logVerifyFailure("get_user", "invalid_recovery_session", {
        supabaseCode: (userError as { code?: string } | null)?.code ?? null,
        supabaseStatus: userError?.status ?? null,
      });
      return jsonError("invalid_recovery_session", "The recovery session is invalid or expired.", 400);
    }
    if (!hasRecoveryMethod(accessToken)) {
      logVerifyFailure("amr_check", "invalid_recovery_amr");
      return jsonError("invalid_recovery_amr", "The recovery session is invalid or expired.", 400);
    }

    const recoveryClient = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: profile, error: profileError } = await recoveryClient
      .from("profiles").select("role").eq("id", verifiedUser.user.id).maybeSingle();
    if (profileError || profile?.role !== "student") {
      logVerifyFailure("profile_check", "forbidden", { hasProfileError: Boolean(profileError) });
      return jsonError("forbidden", "Student password recovery is available in the Android app.", 403);
    }
    return Response.json({ ok: true, recovery_access_token: accessToken }, { headers: NO_STORE });
  } catch {
    logVerifyFailure("exception", "unavailable");
    return jsonError("unavailable", "Password recovery is temporarily unavailable.", 503);
  }
}
