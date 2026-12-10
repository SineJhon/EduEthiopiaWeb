import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "student");
    const url = new URL(request.url);
    const department = url.searchParams.get("department")?.trim() ?? "";
    const subject = url.searchParams.get("subject")?.trim() ?? "";
    const contentType = url.searchParams.get("content_type")?.trim() ?? "";
    if (department.length > 100 || subject.length > 180 || contentType.length > 80) return apiValidation("Access check fields are too long.");
    const { data, error } = await platformRpc(actor.supabase).rpc("student_check_content_access", {
      p_department: department, p_subject: subject, p_content_type: contentType,
    });
    if (error) throw new Error("Access status is unavailable.");
    return Response.json(rpcObject(data));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
