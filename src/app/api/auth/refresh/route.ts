export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const refreshToken = body?.refresh_token;
  if (typeof refreshToken !== "string" || refreshToken.trim().length < 8 || refreshToken.length > 4096) {
    return Response.json({ error: { code: "validation_error", message: "A valid refresh token is required." } }, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ error: { code: "unavailable", message: "Authentication is temporarily unavailable." } }, { status: 503 });
  try {
    const response = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, { method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: refreshToken }), cache: "no-store" });
    const data = await response.json().catch(() => null) as Record<string, unknown> | null;
    if (!response.ok || typeof data?.access_token !== "string" || typeof data.refresh_token !== "string") {
      return Response.json({ error: { code: "unauthenticated", message: "Session expired. Sign in again." } }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ token: data.access_token, refresh_token: data.refresh_token, expires_in: data.expires_in }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "unavailable", message: "Authentication is temporarily unavailable." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
