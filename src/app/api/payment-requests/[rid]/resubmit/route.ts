import { randomUUID } from "node:crypto";
import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
import { inspectUpload, uploadExtension } from "@/lib/platform/uploads";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request, context: { params: Promise<{ rid: string }> }) {
  let actor: Awaited<ReturnType<typeof apiActor>> | undefined;
  let uploadedPath: string | undefined;
  try {
    actor = await apiActor(request, "student");
    const { rid } = await context.params;
    if (!uuid.test(rid)) return apiValidation("Payment request was not found.", 404);
    const { data: current, error: currentError } = await actor.supabase
      .from("payment_requests").select("receipt_path,status").eq("id", rid).eq("profile_id", actor.userId).maybeSingle();
    if (currentError || !current) return apiValidation("Payment request was not found.", 404);
    if (current.status !== "needs_info") return apiValidation("Only a request asking for more information can be resubmitted.", 409);
    const form = await request.formData();
    const reference = String(form.get("reference") ?? "").trim();
    const receipt = form.get("receipt");
    if (reference.length > 120 || !(receipt instanceof File)) return apiValidation("Choose an updated receipt and valid reference.");
    const inspected = await inspectUpload(receipt, 5 * 1024 * 1024);
    const path = `${actor.userId}/${randomUUID()}.${uploadExtension(inspected.fileName)}`;
    const { error: uploadError } = await actor.supabase.storage.from("payment-receipts").upload(path, Buffer.from(inspected.bytes), {
      contentType: inspected.mimeType, cacheControl: "0", upsert: false,
    });
    if (uploadError) return apiValidation("The receipt could not be uploaded.", 400);
    uploadedPath = path;
    const { data, error } = await platformRpc(actor.supabase).rpc("student_resubmit_payment", {
      p_request_id: rid, p_reference: reference, p_receipt_path: path,
    });
    if (error) {
      await actor.supabase.storage.from("payment-receipts").remove([path]);
      uploadedPath = undefined;
      return apiValidation("Only a request asking for more information can be resubmitted.", 409);
    }
    uploadedPath = undefined;
    const result = rpcObject(data);
    const oldReceiptPath = typeof result.old_receipt_path === "string" ? result.old_receipt_path : current.receipt_path;
    const { error: cleanupError } = await actor.supabase.storage.from("payment-receipts").remove([oldReceiptPath]);
    if (cleanupError) console.error("[payment-resubmit] Previous receipt cleanup failed.");
    return Response.json({ id: result.id, status: result.status }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (actor && uploadedPath) await actor.supabase.storage.from("payment-receipts").remove([uploadedPath]).catch(() => undefined);
    if (error instanceof Error && error.message.includes("file")) return apiValidation(error.message);
    return apiErrorResponse(error);
  }
}
