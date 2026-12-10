import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcArray } from "@/lib/platform/rpc";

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
    const instructions = String(body?.instructions ?? "").trim();
    const active = body?.active;
    if (!["CBE", "Telebirr"].includes(method) || typeof active !== "boolean"
      || holder.length > 120 || identifier.length > 120 || instructions.length > 1000) {
      return apiValidation("Payment method configuration is invalid.");
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_update_payment_method", {
      p_method: method, p_account_holder: holder, p_account_identifier: identifier,
      p_instructions: instructions, p_active: active,
    });
    if (error) return apiValidation("Complete the account details before activating this method.");
    return Response.json(data);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
