import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { id } = await context.params;
    if (!uuid.test(id)) return apiValidation("Content not found.", 404);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const status = String(body?.status ?? "");
    if (!["draft", "published", "archived"].includes(status)) return apiValidation("Choose a valid publication state.");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_set_content_state", { p_content_id: id, p_status: status });
    if (error) return apiValidation("Attach a file before publishing, or check the current content state.", 409);
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
