import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request, context: { params: Promise<{ rid: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { rid } = await context.params;
    if (!uuid.test(rid)) return apiValidation("Payment request not found.", 404);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const action = String(body?.action ?? "");
    const reason = String(body?.reason ?? "").trim();
    if (!["approve", "reject", "needs_info"].includes(action) || reason.length > 500
      || (action !== "approve" && reason.length < 3)) return apiValidation("Choose a valid decision and provide a reason when required.");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_review_payment", {
      p_request_id: rid, p_action: action, p_reason: reason,
    });
    if (error) return apiValidation("The request may already be reviewed or the decision is invalid.", 409);
    const result = rpcObject(data);
    if (action === "reject" && typeof result.receipt_path === "string" && result.receipt_path.length > 0) {
      await actor.supabase.storage.from("payment-receipts").remove([result.receipt_path]).catch(() => undefined);
    }
    return Response.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
