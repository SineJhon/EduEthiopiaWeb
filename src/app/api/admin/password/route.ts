import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import type { Database } from "@/lib/supabase/database.types";

export async function POST(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const currentPassword = typeof body?.current_password === "string" ? body.current_password : "";
    const newPassword = typeof body?.new_password === "string" ? body.new_password : "";
    const confirmPassword = typeof body?.confirm_password === "string" ? body.confirm_password : "";

    if (!currentPassword) {
      return apiValidation("Current password is required.");
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return apiValidation("New password must be 8 to 128 characters.");
    }
    if (!/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      return apiValidation("New password must include at least 1 number and 1 special character.");
    }
    if (newPassword !== confirmPassword) {
      return apiValidation("New password and confirmation do not match.");
    }
    if (newPassword === currentPassword) {
      return apiValidation("New password must be different from your current password.");
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return apiValidation("Authentication is temporarily unavailable.", 503);
    }

    const verifyClient = createSupabaseClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: verifyError } = await verifyClient.auth.signInWithPassword({
      email: actor.email,
      password: currentPassword,
    });
    if (verifyError) {
      return apiValidation("Current password is incorrect.", 403);
    }

    const { error: updateError } = await actor.supabase.auth.updateUser({
      password: newPassword,
    });
    if (updateError) {
      return apiValidation(updateError.message || "Password could not be updated.");
    }

    return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
