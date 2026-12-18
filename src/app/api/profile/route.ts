import { NextResponse } from "next/server";
import { apiActor, apiErrorResponse, apiValidation } from "@/lib/api/auth";
import { platformRpc, rpcObject } from "@/lib/platform/rpc";

async function legacyProfile(request: Request) {
  const actor = await apiActor(request, "student");
  const { data: university } = await actor.supabase.from("universities").select("name").eq("id", actor.universityId).maybeSingle();
  let entitlements: unknown[] = [];
  if (actor.role === "student") {
    const { data, error } = await platformRpc(actor.supabase).rpc("student_access_overview", {});
    if (error) throw new Error("Access information is unavailable.");
    entitlements = rpcObject(data).entitlements as unknown[] ?? [];
  }
  return { actor, user: { id: actor.userId, name: actor.fullName, email: actor.email, university: university?.name ?? "", role: actor.role }, entitlements };
}

export async function GET(request: Request) {
  try {
    const { user, entitlements } = await legacyProfile(request);
    return NextResponse.json({ user, entitlements });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { actor } = await legacyProfile(request);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const name = String(body?.name ?? actor.fullName).trim();
    const university = String(body?.university ?? "").trim();
    if (name.length < 2 || name.length > 120 || university.length < 2 || university.length > 160) {
      return apiValidation("Name and university are required.");
    }
    const { data: row, error: universityError } = await actor.supabase.from("universities")
      .select("id,active").eq("name", university).maybeSingle();
    if (universityError || !row) return apiValidation("Choose an active university.");
    if (!row.active && row.id !== actor.universityId) return apiValidation("Choose an active university.");
    const update = row.active
      ? await actor.supabase.from("profiles").update({ full_name: name, university_id: row.id }).eq("id", actor.userId)
      : await actor.supabase.from("profiles").update({ full_name: name }).eq("id", actor.userId);
    const { error } = update;
    if (error) return apiValidation("Profile changes could not be saved.", 400);
    const { data: profile, error: reloadError } = await actor.supabase.from("profiles")
      .select("id,full_name,email,university_id,role").eq("id", actor.userId).single();
    if (reloadError) throw new Error("Profile update could not be confirmed.");
    return NextResponse.json({ user: { id: profile.id, name: profile.full_name, email: profile.email, university, role: profile.role } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
