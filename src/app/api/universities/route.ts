import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse } from "@/lib/api/auth";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("universities").select("name").eq("active", true).order("name");
    if (error) return Response.json({ error: { code: "unavailable", message: "University list is temporarily unavailable." } }, { status: 503 });
    return Response.json({ universities: data.map((row) => row.name) });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
