import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "student");
    const { data, error } = await platformRpc(actor.supabase).rpc("student_access_overview", {});
    if (error) throw new Error("Access information is unavailable.");
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
