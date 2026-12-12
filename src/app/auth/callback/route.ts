import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function adminDestination(value: string | null, origin: URL) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes(String.fromCharCode(92))) return new URL("/admin", origin);
  const target = new URL(value, origin);
  if (target.origin !== origin.origin) return new URL("/admin", origin);
  if (target.pathname === "/reset-password") return target;
  return target.pathname === "/admin" || target.pathname.startsWith("/admin/") ? target : new URL("/admin", origin);
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl;
  const code = origin.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login?error=auth_callback", origin));
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=auth_callback", origin));

  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || typeof userId !== "string") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=auth_callback", origin));
  }
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (profileError || !profile) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=auth_callback", origin));
  }
  if (profile.role !== "admin") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/register?confirmed=1", origin));
  }
  return NextResponse.redirect(adminDestination(origin.searchParams.get("next"), origin));
}
