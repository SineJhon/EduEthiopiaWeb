import { apiActor, apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ rid: string }> }) {
  try {
    const actor = await apiActor(request, "admin");
    const { rid } = await context.params;
    if (!uuid.test(rid)) return Response.json({ error: { code: "not_found", message: "Payment request not found." } }, { status: 404 });
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_get_payment_request", { p_request_id: rid });
    if (error || data === null) return Response.json({ error: { code: "not_found", message: "Payment request not found." } }, { status: 404 });
    const result = rpcObject(data);
    const student = result.student && typeof result.student === "object" && !Array.isArray(result.student)
      ? result.student as Record<string, unknown> : {};
    result.student_name = typeof student.full_name === "string" ? student.full_name : null;
    result.student_email = typeof student.email === "string" ? student.email : null;
    result.student_id = typeof student.id === "string" ? student.id : null;
    result.university = typeof student.university === "string" ? student.university : null;
    delete result.student;
    delete result.receipt_path;
    result.receipt_url = `/api/admin/requests/${rid}/receipt`;
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
