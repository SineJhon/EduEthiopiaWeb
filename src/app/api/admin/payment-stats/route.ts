import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_payment_dashboard_stats", {});
    if (error) throw new Error("Payment reporting is unavailable.");
    return Response.json(rpcObject(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
