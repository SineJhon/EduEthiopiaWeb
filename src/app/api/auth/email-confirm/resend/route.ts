import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse, apiValidation } from "@/lib/api/auth";

function confirmationRedirect() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://eduethiopia.sinejhon.studio";
  return new URL("/auth/confirm", siteUrl).toString();
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return apiValidation("Enter a valid email address.");
  }
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: confirmationRedirect() },
    });
    if (error) {
      const limited = error.status === 429 || error.message.toLowerCase().includes("rate limit");
      return apiValidation(
        limited ? "Please wait before requesting another verification email." : "We could not request a verification email. If your address is already confirmed, sign in instead.",
        limited ? 429 : 400,
      );
    }
    return Response.json({ ok: true, requested: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
