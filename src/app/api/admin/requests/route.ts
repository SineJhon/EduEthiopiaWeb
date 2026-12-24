import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const query = new URL(request.url).searchParams;
    const status = query.get("status") ?? "";
    const method = query.get("method") ?? "";
    const search = query.get("q")?.trim() ?? "";
    const page = Number(query.get("page") ?? 1);
    const from = query.get("from") || null, to = query.get("to") || null, sort = query.get("sort") ?? "date_desc";
    if (search.length > 100 || !Number.isInteger(page) || page < 1 || page > 10000
      || (status && !["pending","approved","rejected","needs_info"].includes(status))
      || (method && !["CBE","Telebirr"].includes(method))
      || (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (to && !/^\d{4}-\d{2}-\d{2}$/.test(to))
      || !["date_desc","date_asc","amount_desc","amount_asc","name_asc","name_desc"].includes(sort)) {
      return Response.json({ error: { code: "validation_error", message: "Payment filters are invalid." } }, { status: 400 });
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_list_payment_requests_filtered", {
      p_status: status || null, p_method: method || null, p_search: search || null, p_from: from, p_to: to,
      p_sort: sort, p_page: page, p_page_size: 25,
    });
    if (error) throw new Error("Payment requests are unavailable.");
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
