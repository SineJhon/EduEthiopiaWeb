import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page") ?? 1);
    const search = query.get("q")?.trim() ?? "";
    if (!Number.isInteger(page) || page < 1 || page > 10000 || search.length > 100) {
      return Response.json({ error: { code: "validation_error", message: "Audit filters are invalid." } }, { status: 400 });
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_list_audit_logs", {
      p_search: search || null, p_page: page, p_page_size: 25,
    });
    if (error) throw new Error("Audit records are unavailable.");
    return Response.json(rpcObject(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
