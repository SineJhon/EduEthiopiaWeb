import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "student");
    const query = new URL(request.url).searchParams;
    const search = query.get("q")?.trim() ?? "";
    const page = Number(query.get("page") ?? 1);
    if (search.length > 100 || !Number.isInteger(page) || page < 1 || page > 10000) {
      return Response.json({ error: { code: "validation_error", message: "Content filters are invalid." } }, { status: 400 });
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("student_list_published_content", {
      p_search: search || null, p_page: page, p_page_size: 25,
    });
    if (error) throw new Error("Published content is unavailable.");
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
