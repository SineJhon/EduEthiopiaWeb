import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const query = new URL(request.url).searchParams;
    const status = query.get("status") ?? "";
    const search = query.get("q")?.trim() ?? "";
    const page = Number(query.get("page") ?? 1);
    if (search.length > 100 || !Number.isInteger(page) || page < 1 || page > 10000) {
      return Response.json({ error: { code: "validation_error", message: "Payment filters are invalid." } }, { status: 400 });
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_list_payment_requests", {
      p_status: status || null, p_search: search || null, p_page: page, p_page_size: 25,
    });
    if (error) throw new Error("Payment requests are unavailable.");
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
