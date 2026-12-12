import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { meetsStudentPasswordPolicy } from "@/lib/auth/password-policy";

function confirmationRedirect() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://eduethiopia.sinejhon.studio";
  return new URL("/auth/confirm", siteUrl).toString();
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const name = String(body?.name ?? body?.full_name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const universityName = String(body?.university ?? "").trim();
    if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || !meetsStudentPasswordPolicy(password) || universityName.length < 2) {
      return apiValidation("Provide a valid name, email, password, and university.");
    }
    const supabase = await createClient();
    const { data: university, error: universityError } = await supabase
      .from("universities").select("id").eq("name", universityName).eq("active", true).maybeSingle();
    if (universityError) return apiValidation("Registration is temporarily unavailable.", 503);
    if (!university) return apiValidation("Choose an active university.");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name, university_id: university.id },
        emailRedirectTo: confirmationRedirect(),
      },
    });
    if (error) return apiValidation("We could not create the account. Check the details or try signing in.", 400);
    const duplicate = Array.isArray(data.user?.identities) && data.user.identities.length === 0;
    return Response.json({
      ok: true,
      requires_confirmation: !data.session,
      verification_email_requested: !data.session && !duplicate,
    }, { status: duplicate ? 200 : 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

