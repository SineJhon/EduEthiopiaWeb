import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { meetsStudentPasswordPolicy } from "@/lib/auth/password-policy";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const tokenHash = body?.token_hash;
  const password = body?.password;
  if (typeof tokenHash !== "string" || tokenHash.length < 20 || tokenHash.length > 2048 || typeof password !== "string" || !meetsStudentPasswordPolicy(password)) {
    return Response.json({ error: { code: "validation_error", message: "The recovery link or password is invalid." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  try {
    const verified = await fetch(url + "/auth/v1/verify", {
      method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: tokenHash, type: "recovery" }), cache: "no-store",
    });
    const session = await verified.json().catch(() => null) as { access_token?: unknown; user?: { id?: unknown } } | null;
    if (!verified.ok || typeof session?.access_token !== "string" || typeof session.user?.id !== "string") {
      return Response.json({ error: { code: "invalid_recovery", message: "The recovery link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const supabase = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: "Bearer " + session.access_token } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser(session.access_token);
    if (userError || userData.user?.id !== session.user.id) return Response.json({ error: { code: "invalid_recovery", message: "The recovery link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", session.user.id).maybeSingle();
    if (profileError || profile?.role !== "student") return Response.json({ error: { code: "forbidden", message: "Student password recovery is available in the Android app." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    const updated = await fetch(url + "/auth/v1/user", {
      method: "PUT", headers: { apikey: key, Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
      body: JSON.stringify({ password }), cache: "no-store",
    });
    if (!updated.ok) return Response.json({ error: { code: "update_failed", message: "The password could not be updated." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    return Response.json({ ok: true, message: "Password updated. Sign in with the new password." }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
