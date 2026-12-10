import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse, apiValidation } from "@/lib/api/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return apiValidation("Enter a valid email address.");
    }
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?next=%2Freset-password`,
    });
    return Response.json({ message: "If an account matches, reset instructions will be sent when email delivery is configured." });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
