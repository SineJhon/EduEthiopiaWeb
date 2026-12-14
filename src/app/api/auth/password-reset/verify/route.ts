import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const suppliedAccessToken = body?.access_token;
  const hasAccessToken = typeof suppliedAccessToken === "string" && suppliedAccessToken.length >= 40 && suppliedAccessToken.length <= 8192;
  if (!hasAccessToken) {
    return Response.json({ error: { code: "validation_error", message: "The recovery link is invalid." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });

  try {
    // GoTrue has consumed the email OTP before redirecting here. Validate only
    // the resulting bearer session; never reinterpret the original /verify
    // `token` query value as a session token or token_hash.
    const accessToken = suppliedAccessToken as string;
    const userClient = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await userClient.auth.getUser(accessToken);
    if (error || !data.user?.id) {
      return Response.json({ error: { code: "invalid_recovery", message: "The recovery link is invalid or expired." } }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const userId = data.user.id;

    const recoveryClient = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: profile, error: profileError } = await recoveryClient
      .from("profiles").select("role").eq("id", userId).maybeSingle();
    if (profileError || profile?.role !== "student") {
      return Response.json({ error: { code: "forbidden", message: "Student password recovery is available in the Android app." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ ok: true, recovery_access_token: accessToken }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "unavailable", message: "Password recovery is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
