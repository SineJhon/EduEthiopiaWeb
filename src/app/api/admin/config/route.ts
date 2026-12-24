import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcArray } from "@/lib/platform/rpc";
import type { Database } from "@/lib/supabase/database.types";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_payment_methods", {});
    if (error) throw new Error("Payment configuration is unavailable.");
    return Response.json({ payment_methods: rpcArray(data) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const method = String(body?.method ?? "");
    const holder = String(body?.account_holder ?? "").trim();
    const identifier = String(body?.account_identifier ?? "").trim();
    const instructions = String(body?.instructions ?? "").trim() || `Send payment to ${holder} (${identifier}) and upload your receipt.`;
    const additionalInfo = String(body?.additional_info ?? "").trim();
    const active = body?.active;
    const password = typeof body?.password === "string" ? body.password : "";
    const displayOrder = Number.isInteger(body?.display_order) ? Number(body?.display_order) : method === "CBE" ? 10 : 20;
    if (!["CBE", "Telebirr"].includes(method) || typeof active !== "boolean"
      || holder.length < 2 || holder.length > 120 || identifier.length < 3 || identifier.length > 120
      || instructions.length > 1000 || additionalInfo.length > 500
      || displayOrder < 0 || displayOrder > 1000) {
      return apiValidation("Payment method configuration is invalid.");
    }
    if (!password) {
      return apiValidation("Administrator password is required to save changes.");
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return apiValidation("Authentication is temporarily unavailable.", 503);
    }
    const verifyClient = createSupabaseClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: authError } = await verifyClient.auth.signInWithPassword({
      email: actor.email,
      password,
    });
    if (authError) {
      return apiValidation("Incorrect administrator password.", 403);
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_save_payment_method_details", {
      p_method: method, p_account_holder: holder, p_account_identifier: identifier,
      p_instructions: instructions, p_additional_info: additionalInfo, p_active: active, p_display_order: displayOrder,
    });
    if (error) return apiValidation("Payment method changes could not be saved. Check the values and try again.");
    return Response.json(data);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
