import { apiActor, apiErrorResponse } from "@/lib/api/auth";
export async function GET(request: Request) {
  try {
    const actor = await apiActor(request, "admin");
    const { data, error } = await actor.supabase.from("universities").select("id,name").eq("active", true).order("name");
    if (error) throw new Error("University list is unavailable.");
    return Response.json({ universities: data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
