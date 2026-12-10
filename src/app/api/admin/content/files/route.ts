import { randomUUID } from "node:crypto";
import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
import { inspectUpload, uploadExtension } from "@/lib/platform/uploads";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let actor: Awaited<ReturnType<typeof apiActor>> | undefined;
  let newUpload: string | undefined;
  try {
    actor = await apiActor(request, "admin");
    const form = await request.formData();
    const contentId = String(form.get("content_id") ?? "");
    const file = form.get("file");
    if (!uuid.test(contentId) || !(file instanceof File)) return apiValidation("Choose a content record and file.");
    const inspected = await inspectUpload(file, 25 * 1024 * 1024, true);
    const { data: found, error: findError } = await platformRpc(actor.supabase).rpc("admin_find_file_blob", { p_sha256: inspected.sha256 });
    if (findError) throw new Error("File deduplication check is unavailable.");

    let storagePath: string;
    if (found && typeof found === "object" && !Array.isArray(found)
      && typeof (found as Record<string, unknown>).storage_path === "string") {
      storagePath = (found as Record<string, string>).storage_path;
    } else {
      storagePath = `${actor.userId}/${randomUUID()}.${uploadExtension(inspected.fileName)}`;
      const { error: uploadError } = await actor.supabase.storage.from("educational-materials").upload(
        storagePath, Buffer.from(inspected.bytes), { contentType: inspected.mimeType, cacheControl: "0", upsert: false },
      );
      if (uploadError) return apiValidation("The educational file could not be uploaded.", 400);
      newUpload = storagePath;
    }

    const { data, error } = await platformRpc(actor.supabase).rpc("admin_attach_content_file", {
      p_content_id: contentId,
      p_storage_path: storagePath,
      p_file_name: inspected.fileName,
      p_mime_type: inspected.mimeType,
      p_file_size: inspected.size,
      p_sha256: inspected.sha256,
    });
    if (error) {
      if (newUpload) await actor.supabase.storage.from("educational-materials").remove([newUpload]);
      newUpload = undefined;
      return apiValidation("The upload could not be attached to this content record.", 400);
    }
    const result = rpcObject(data);
    const canonicalPath = result.storage_path;
    if (newUpload && canonicalPath !== newUpload) await actor.supabase.storage.from("educational-materials").remove([newUpload]);
    newUpload = undefined;
    return Response.json({ file_id: result.file_id, reused: result.reused === true }, { status: 201 });
  } catch (error) {
    if (actor && newUpload) await actor.supabase.storage.from("educational-materials").remove([newUpload]).catch(() => undefined);
    if (error instanceof Error && (error.message.includes("file") || error.message.includes("File"))) return apiValidation(error.message);
    return apiErrorResponse(error);
  }
}
