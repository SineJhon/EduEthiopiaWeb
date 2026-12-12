
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const tokenHash = body?.token_hash;
  if (typeof tokenHash !== "string" || tokenHash.length < 20 || tokenHash.length > 2048) {
    return Response.json({ error: { code: "validation_error", message: "The confirmation link is invalid." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ error: { code: "unavailable", message: "Email confirmation is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  try {
    const response = await fetch(url + "/auth/v1/verify", {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: tokenHash, type: "email" }),
      cache: "no-store",
    });
    const result = await response.json().catch(() => null) as {
      access_token?: unknown;
      user?: { id?: unknown };
    } | null;
    if (!response.ok || typeof result?.user?.id !== "string" || typeof result.access_token !== "string") {
      return Response.json({ error: { code: "invalid_confirmation", message: "The confirmation link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const confirmedUser = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${result.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: profile, error: profileError } = await confirmedUser
      .from("profiles").select("role").eq("id", result.user.id).maybeSingle();
    if (profileError || profile?.role !== "student") {
      return Response.json({ error: { code: "student_profile_unavailable", message: "This confirmation link could not be completed for a student account." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ ok: true, message: "Email confirmed. You can now sign in in the EduEthiopia Android app." }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "unavailable", message: "Email confirmation is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
