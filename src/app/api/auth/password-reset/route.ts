import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const validation = (message: string, status = 400) => Response.json(
  { error: { code: status === 400 ? "validation_error" : "unavailable", message } },
  { status, headers: { "Cache-Control": "no-store" } },
);

function recoveryRedirect() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://eduethiopia.sinejhon.studio";
  return new URL("/auth/recovery", siteUrl).toString();
}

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
    // Student recovery routes through an HTTPS bridge (/auth/recovery) in the
    // email template so Go html/template never rejects a custom scheme with
    // ZgotmplZ and mail scanners cannot consume the OTP before the app runs.
    const supabase = createSupabaseClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: recoveryRedirect() });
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
