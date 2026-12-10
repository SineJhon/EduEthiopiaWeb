import { apiActor, apiErrorResponse } from "@/lib/api/auth";

export async function POST(request: Request) {
  try {
    const actor = await apiActor(request);
    const authorization = request.headers.get("authorization") ?? "";
    if (authorization.startsWith("Bearer ")) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (url && key) {
        await fetch(`${url}/auth/v1/logout`, {
          method: "POST",
          headers: { apikey: key, Authorization: authorization },
          cache: "no-store",
        }).catch(() => undefined);
      }
    } else {
      await actor.supabase.auth.signOut();
    }
    return Response.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
