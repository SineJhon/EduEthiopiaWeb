import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

function hasRecoveryMethod(accessToken: string) {
  try {
    const encodedClaims = accessToken.split(".")[1];
    if (!encodedClaims) return false;
    const claims = JSON.parse(Buffer.from(encodedClaims, "base64url").toString("utf8")) as {
      amr?: Array<{ method?: string }>;
    };
    // The token is checked with Auth's getUser call before this claim is trusted.
    return Array.isArray(claims.amr) && claims.amr.some((method) => method.method === "recovery");
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const tokenHash = body?.token_hash;
  if (typeof tokenHash !== "string" || tokenHash.length < 20 || tokenHash.length > 2048) {
    return Response.json({ error: { code: "validation_error", message: "The recovery link is invalid." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });

  try {
    const supabase = createSupabaseClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    const session = data.session;
    if (error || !session?.access_token || !data.user?.id) {
      return Response.json({ error: { code: "invalid_recovery", message: "The recovery link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const accessToken = session.access_token;
    const { data: verifiedUser, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError || verifiedUser.user?.id !== data.user.id || !hasRecoveryMethod(accessToken)) {
      return Response.json({ error: { code: "invalid_recovery", message: "The recovery link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }

    const recoveryClient = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: profile, error: profileError } = await recoveryClient
      .from("profiles").select("role").eq("id", verifiedUser.user.id).maybeSingle();
    if (profileError || profile?.role !== "student") {
      return Response.json({ error: { code: "forbidden", message: "Student password recovery is available in the Android app." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ ok: true, recovery_access_token: accessToken }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
