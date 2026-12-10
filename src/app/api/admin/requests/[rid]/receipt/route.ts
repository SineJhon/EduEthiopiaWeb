import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ rid: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { rid } = await context.params;
    if (!uuid.test(rid)) return Response.json({ error: { code: "not_found", message: "Receipt not found." } }, { status: 404 });
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_get_payment_request", { p_request_id: rid });
    if (error || data === null) return Response.json({ error: { code: "not_found", message: "Receipt not found." } }, { status: 404 });
    const path = rpcObject(data).receipt_path;
    if (typeof path !== "string") return Response.json({ error: { code: "not_found", message: "Receipt not found." } }, { status: 404 });
    const { data: signed, error: signedError } = await actor.supabase.storage.from("payment-receipts").createSignedUrl(path, 60);
    if (signedError || !signed?.signedUrl) throw new Error("Receipt preview is unavailable.");
    return Response.redirect(signed.signedUrl, 303);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
