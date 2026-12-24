import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin"), query = new URL(request.url).searchParams;
    const page = Number(query.get("page") ?? 1), search = query.get("q")?.trim() ?? "";
    const access = query.get("access") ?? "all", payment = query.get("payment") ?? "all";
    const university = query.get("university") || null, from = query.get("from") || null, to = query.get("to") || null;
    if (!Number.isInteger(page) || page < 1 || page > 10000 || search.length > 100 || !["all","with_access","without_access"].includes(access)
      || !["all","pending","approved","rejected","needs_info","none"].includes(payment)
      || (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (to && !/^\d{4}-\d{2}-\d{2}$/.test(to))) return apiValidation("Student filters are invalid.");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_list_students_filtered", { p_page: page, p_page_size: 25,
      p_search: search || null, p_university_id: university, p_from: from, p_to: to, p_access: access, p_payment: payment });
    if (error) throw new Error("Student directory is unavailable.");
    return Response.json(rpcObject(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PATCH() {
  return Response.json(
    { error: "Student profile editing is disabled." },
    { status: 405, headers: { "Cache-Control": "private, no-store" } },
  );
}
