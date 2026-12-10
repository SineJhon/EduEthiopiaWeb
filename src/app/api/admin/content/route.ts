import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page") ?? 1);
    const search = query.get("q")?.trim() ?? "";
    const status = query.get("status") ?? "all";
    const universityId = query.get("university") ?? "";
    if (!Number.isInteger(page) || page < 1 || page > 10000 || search.length > 100) {
      return apiValidation("Content filters are invalid.");
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_list_content", {
      p_status: status, p_search: search || null, p_university_id: universityId || null, p_page: page, p_page_size: 25,
    });
    if (error) throw new Error("Content records are unavailable.");
    return Response.json(rpcObject(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const title = String(body?.title ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const subject = String(body?.subject ?? "").trim();
    const moduleName = String(body?.module ?? "").trim();
    const contentType = String(body?.content_type ?? "");
    const universityId = body?.university_id === "" || body?.university_id == null ? null : String(body.university_id);
    if (title.length < 2 || title.length > 180 || description.length > 2000 || subject.length < 2 || subject.length > 140
      || moduleName.length > 180 || !["module_pdf", "notes", "study_material", "other"].includes(contentType)) {
      return apiValidation("Content metadata is invalid.");
    }
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_save_content", {
      p_content_id: null, p_title: title, p_description: description, p_subject: subject, p_module: moduleName,
      p_content_type: contentType, p_university_id: universityId,
    });
    if (error || typeof data !== "string") return apiValidation("Content could not be created.");
    return Response.json({ id: data, status: "draft" }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
