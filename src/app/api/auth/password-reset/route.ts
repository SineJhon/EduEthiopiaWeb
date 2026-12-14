import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const validation = (message: string, status = 400) => Response.json(
  { error: { code: status === 400 ? "validation_error" : "unavailable", message } },
  { status, headers: { "Cache-Control": "no-store" } },
);

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return validation("Enter a valid email address.");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) {
      return validation("Password recovery is temporarily unavailable.", 503);
    }
    // This endpoint is called by Flutter, which cannot retain a server-side
    // PKCE verifier cookie. Use the native implicit redirect so Supabase
    // returns the recovery session in the app link fragment.
    const supabase = createSupabaseClient(url, key, {
      auth: {
        flowType: "implicit",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: "com.example.eduethiopia://auth/recovery" });
    if (error) {
      return Response.json(
        { error: { code: "unavailable", message: "Password recovery is temporarily unavailable. Please try again later." } },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    return Response.json({ message: "If an account matches, recovery instructions will be sent to its email." }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      { error: { code: "unavailable", message: "Password recovery is temporarily unavailable. Please try again later." } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
