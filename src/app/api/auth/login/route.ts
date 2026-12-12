import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse, apiValidation } from "@/lib/api/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 128) {
      return apiValidation("Enter a valid email address and password.");
    }
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      const confirmation = error?.message.toLowerCase().includes("email not confirmed");
      return apiValidation(confirmation ? "Confirm your email before signing in." : "Email or password is incorrect.", confirmation ? 403 : 401);
    }
    const { data: profile, error: profileError } = await supabase.from("profiles")
      .select("id,full_name,email,university_id,role").eq("id", data.user.id).maybeSingle();
    if (profileError || !profile) return apiValidation("Your account profile is not ready.", 503);
    if (profile.role !== "student") return apiValidation("This sign-in is for student accounts in the Android app.", 403);
    const { data: university } = await supabase.from("universities").select("name")
      .eq("id", profile.university_id).maybeSingle();
    return Response.json({
      token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: { id: profile.id, name: profile.full_name, email: profile.email, university: university?.name ?? "", role: profile.role },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
