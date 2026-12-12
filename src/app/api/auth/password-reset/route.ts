import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse, apiValidation } from "@/lib/api/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return apiValidation("Enter a valid email address.");
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: "com.example.eduethiopia://auth/recovery" });
    if (error) return apiValidation("We could not submit the recovery request. Please try again later.", 503);
    return Response.json({ message: "If an account matches, recovery instructions will be sent to its email." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
