import { randomUUID } from "node:crypto";
import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";
import { inspectUpload, uploadExtension } from "@/lib/platform/uploads";

const receiptMaxBytes = 5 * 1024 * 1024;

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "student");
    const { data, error } = await platformRpc(actor.supabase).rpc("student_list_payment_requests", {});
    if (error) throw new Error("Payment history is unavailable.");
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  let actor: Awaited<ReturnType<typeof apiActor>> | undefined;
  let uploadedPath: string | undefined;
  try {
    actor = await apiActor(request, "student");
    const form = await request.formData();
    const planId = Number(form.get("plan_id"));
    const method = String(form.get("method") ?? "");
    const reference = String(form.get("reference") ?? "").trim();
    const idempotencyKey = String(form.get("idempotency_key") ?? "").trim();
    const overwrite = String(form.get("overwrite") ?? "") === "true";
    const receipt = form.get("receipt");
    if (planId !== 1 || !["CBE", "Telebirr"].includes(method) || reference.length > 120
      || idempotencyKey.length < 8 || idempotencyKey.length > 100 || !(receipt instanceof File)) {
      return apiValidation("Choose the whole-platform option, an available payment method, a receipt, and a valid reference.");
    }
    const inspected = await inspectUpload(receipt, receiptMaxBytes);
    const path = `${actor.userId}/${randomUUID()}.${uploadExtension(inspected.fileName)}`;
    const { error: uploadError } = await actor.supabase.storage.from("payment-receipts").upload(path, Buffer.from(inspected.bytes), {
      contentType: inspected.mimeType, cacheControl: "0", upsert: false,
    });
    if (uploadError) return apiValidation("The receipt could not be uploaded. Check the file and try again.", 400);
    uploadedPath = path;
    const rpcName = overwrite ? "student_overwrite_payment" : "student_submit_payment";
    const { data, error } = await platformRpc(actor.supabase).rpc(rpcName, {
      p_method: method, p_reference: reference, p_receipt_path: path, p_idempotency_key: idempotencyKey,
    });
    if (error) {
      await actor.supabase.storage.from("payment-receipts").remove([path]);
      uploadedPath = undefined;
      if (error.message.toLowerCase().includes("active payment request")) {
        return Response.json(
          { error: { code: "active_request_exists", message: "A receipt is already uploaded and awaiting review. Confirm if you want to overwrite it." } },
          { status: 409 },
        );
      }
      return apiValidation("The payment request could not be submitted. Confirm the payment method is active and try again.", 400);
    }
    const result = rpcObject(data);
    if (result.created === false) {
      await actor.supabase.storage.from("payment-receipts").remove([path]);
      uploadedPath = undefined;
    } else if (result.overwritten === true && typeof result.old_receipt_path === "string" && result.old_receipt_path.length > 0) {
      await actor.supabase.storage.from("payment-receipts").remove([result.old_receipt_path]).catch(() => undefined);
    }
    return Response.json({
      id: result.id,
      status: result.status,
      amount: result.amount,
      currency: result.currency,
      overwritten: result.overwritten === true,
      message: result.overwritten === true
        ? "Receipt overwritten and submitted for administrator review."
        : result.created === false
          ? "This submission was already received."
          : "Request submitted. Access remains pending until administrator review.",
    }, { status: result.created === false || result.overwritten === true ? 200 : 201 });
  } catch (error) {
    if (actor && uploadedPath) await actor.supabase.storage.from("payment-receipts").remove([uploadedPath]).catch(() => undefined);
    if (error instanceof Error && error.message.includes("file")) return apiValidation(error.message);
    return apiErrorResponse(error);
  }
}
