import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc } from "@/lib/platform/rpc";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { id } = await context.params;
    if (!uuid.test(id)) return Response.json({ error: { code: "not_found", message: "File not found." } }, { status: 404 });
    const { data: path, error } = await platformRpc(actor.supabase).rpc("admin_content_file_path", { p_file_id: id });
    if (error || typeof path !== "string") return Response.json({ error: { code: "not_found", message: "File not found." } }, { status: 404 });
    const { data, error: signedError } = await actor.supabase.storage.from("educational-materials").createSignedUrl(path, 300, { download: true });
    if (signedError || !data?.signedUrl) throw new Error("File download is unavailable.");
    return Response.redirect(data.signedUrl, 303);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
