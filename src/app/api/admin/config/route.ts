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
    const additionalInfo = String(body?.additional_info ?? "").trim();
    const active = body?.active;
    const displayOrder = body?.display_order;
    if (!["CBE", "Telebirr"].includes(method) || typeof active !== "boolean"
      || holder.length < 2 || holder.length > 120 || identifier.length < 3 || identifier.length > 120
      || instructions.length < 3 || instructions.length > 1000 || additionalInfo.length > 500
      || !Number.isInteger(displayOrder) || Number(displayOrder) < 0 || Number(displayOrder) > 1000
      || body?.confirmed !== true) {
      return apiValidation("Payment method configuration is invalid.");
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_save_payment_method_details", {
      p_method: method, p_account_holder: holder, p_account_identifier: identifier,
      p_instructions: instructions, p_additional_info: additionalInfo, p_active: active, p_display_order: Number(displayOrder),
    });
    if (error) return apiValidation("Payment method changes could not be saved. Check the values and try again.");
    return Response.json(data);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
