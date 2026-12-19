import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { id } = await context.params;
    if (!UUID.test(id)) return apiValidation("Student identifier is invalid.");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_student_management_detail", { p_student_id: id });
    if (error) throw new Error("Student details are unavailable.");
    return Response.json(rpcObject(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
