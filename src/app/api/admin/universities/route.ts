import { apiActor, apiErrorResponse, apiValidation, verifyAdminPassword } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page") ?? 1), search = query.get("q")?.trim() ?? "";
    if (!Number.isInteger(page) || page < 1 || page > 10000 || search.length > 100) return apiValidation("University filters are invalid.");
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_list_universities", { p_page: page, p_page_size: 25, p_search: search || null });
    if (error) throw new Error("University list is unavailable.");
    return Response.json(rpcObject(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const id = typeof body?.id === "string" ? body.id : null;
    const password = typeof body?.password === "string" ? body.password : "";
    if (name.length < 2 || name.length > 160) return apiValidation("University name must be 2 to 160 characters.");
    const authFailure = await verifyAdminPassword(actor.email, password);
    if (authFailure) return authFailure;
    const { data, error } = await platformRpc(actor.supabase).rpc("admin_save_university", { p_university_id: id, p_name: name });
    if (error) return apiValidation(error.message.includes("already exists") ? "A university with this name already exists." : "University could not be saved.");
    return Response.json({ id: data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const password = typeof body?.password === "string" ? body.password : "";
    if (typeof body?.id !== "string" || typeof body.active !== "boolean") return apiValidation("University state is invalid.");
    if (body.active === false && body.confirm !== true) return apiValidation("Confirm deactivation before continuing.");
    const authFailure = await verifyAdminPassword(actor.email, password);
    if (authFailure) return authFailure;
    const { error } = await platformRpc(actor.supabase).rpc("admin_set_university_active", { p_university_id: body.id, p_active: body.active });
    if (error) return apiValidation("University status could not be updated.");
    return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const password = typeof body?.password === "string" ? body.password : "";
    if (typeof body?.id !== "string" || body.confirm !== true) {
      return apiValidation("Confirm university deletion before continuing.");
    }
    const authFailure = await verifyAdminPassword(actor.email, password);
    if (authFailure) return authFailure;
    const { error } = await platformRpc(actor.supabase).rpc("admin_delete_university", {
      p_university_id: body.id,
    });
    if (error) {
      const msg = error.message.includes("linked students or content")
        ? "Cannot delete a university that has linked students or educational content. Deactivate it instead."
        : "University could not be deleted.";
      return apiValidation(msg);
    }
    return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
