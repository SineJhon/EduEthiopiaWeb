import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page") ?? 1);
    const search = query.get("q")?.trim() ?? "";
    const status = query.get("status") ?? "all";
    const category = query.get("category")?.trim() ?? "";
    const subject = query.get("subject")?.trim() ?? "";
    const sort = query.get("sort") ?? "updated_desc";

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 10000 ||
      search.length > 100 ||
      category.length > 100 ||
      subject.length > 140 ||
      !["all", "draft", "published", "archived"].includes(status) ||
      ![
        "updated_desc",
        "updated_asc",
        "title_asc",
        "title_desc",
        "sort_order_asc",
      ].includes(sort)
    ) {
      return apiValidation("Video filters are invalid.");
    }

    const { data, error } = await platformRpc(actor.supabase).rpc(
      "admin_list_videos",
      {
        p_status: status,
        p_search: search || null,
        p_category: category || null,
        p_subject: subject || null,
        p_sort: sort,
        p_page: page,
        p_page_size: 25,
      },
    );

    if (error) {
      throw new Error("Video records are unavailable.");
    }

    return Response.json(rpcObject(data), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
