import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse, apiValidation } from "@/lib/api/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const name = String(body?.name ?? body?.full_name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const universityName = String(body?.university ?? "").trim();
    if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || password.length < 10 || password.length > 128 || universityName.length < 2) {
      return apiValidation("Provide a valid name, email, password, and university.");
    }
    const supabase = await createClient();
    const { data: university, error: universityError } = await supabase
      .from("universities").select("id").eq("name", universityName).eq("active", true).maybeSingle();
    if (universityError) return apiValidation("Registration is temporarily unavailable.", 503);
    if (!university) return apiValidation("Choose an active university.");
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name, university_id: university.id },
        emailRedirectTo: `${siteUrl}/auth/callback?next=%2Fdashboard`,
      },
    });
    if (error) return apiValidation("We could not create the account. Check the details or try signing in.", 400);
    return Response.json({
      ok: true,
      message: data.session ? "Account created." : "Registration accepted. Confirm your email to finish setup.",
    }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
