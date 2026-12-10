import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
function destination(value: string | null, origin: URL) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return new URL("/dashboard", origin);
  const target = new URL(value, origin);
  return target.origin === origin.origin ? target : new URL("/dashboard", origin);
}
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login?error=auth_callback", request.url));
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=auth_callback", request.url));
  return NextResponse.redirect(destination(request.nextUrl.searchParams.get("next"), request.nextUrl));
}