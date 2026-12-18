import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { id } = await context.params;
    if (!uuid.test(id)) return apiValidation("Content not found.", 404);
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_get_content", { p_content_id: id });
    if (error || data === null) return apiValidation("Content not found.", 404);
    const result = rpcObject(data);
    if (result.file && typeof result.file === "object" && !Array.isArray(result.file)) {
      const file = result.file as Record<string, string | number | undefined>;
      if (file.id) file.url = `/api/admin/content/files/${file.id}`;
    }
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { id } = await context.params;
    if (!uuid.test(id)) return apiValidation("Content not found.", 404);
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
      p_content_id: id, p_title: title, p_description: description, p_subject: subject, p_module: moduleName,
      p_content_type: contentType, p_university_id: universityId,
    });
    if (error || typeof data !== "string") return apiValidation("Content could not be saved.");
    if (typeof body?.is_free_preview === "boolean") {
      const { error: tierError } = await platformRpc(actor.supabase).rpc("admin_set_content_access_tier", { p_content_id: id, p_is_free_preview: body.is_free_preview });
      if (tierError) return apiValidation("Content was saved, but its access setting could not be updated.", 409);
    }
    return Response.json({ id: data, status: "saved" });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
