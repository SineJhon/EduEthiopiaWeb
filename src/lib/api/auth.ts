import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export type ApiActor = {
  userId: string;
  email: string;
  fullName: string;
  universityId: string;
  role: "student" | "admin";
  supabase: Awaited<ReturnType<typeof createClient>>;
};

export async function apiActor(request: Request, expectedRole?: "student" | "admin"): Promise<ApiActor> {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  let supabase: ApiActor["supabase"];
  let userId: string | undefined;

  if (token) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new ApiError(503, "service_unavailable", "Authentication is temporarily unavailable.");
    const bearerClient = createSupabaseClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await bearerClient.auth.getUser(token);
    if (error || !data.user) throw new ApiError(401, "authentication_required", "Please sign in again.");
    userId = data.user.id;
    supabase = bearerClient as unknown as ApiActor["supabase"];
  } else {
    supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new ApiError(401, "authentication_required", "Please sign in.");
    userId = data.user.id;
  }

  const mutation = ["POST", "PATCH", "PUT", "DELETE"].includes(request.method.toUpperCase());
  if (!token && mutation) {
    const origin = request.headers.get("origin");
    let sameOrigin = false;
    try {
      sameOrigin = Boolean(origin) && new URL(origin!).origin === new URL(request.url).origin;
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) throw new ApiError(403, "csrf_failed", "Refresh the page and try again.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id,full_name,email,university_id,role")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) throw new ApiError(503, "profile_unavailable", "Your account profile is temporarily unavailable.");
  if (!profile) throw new ApiError(403, "profile_required", "A student profile is required to continue.");
  if (expectedRole && profile.role !== expectedRole) {
    throw new ApiError(403, "forbidden", expectedRole === "admin" ? "Administrator access is required." : "Student access is required.");
  }

  return {
    userId,
    email: profile.email,
    fullName: profile.full_name,
    universityId: profile.university_id,
    role: profile.role,
    supabase,
  };
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  return NextResponse.json({ error: { code: "request_failed", message: "The request could not be completed." } }, { status: 500 });
}

export function apiValidation(message: string, status = 400) {
  return NextResponse.json({ error: { code: "validation_error", message } }, { status });
}

export async function verifyAdminPassword(email: string, password: string): Promise<Response | null> {
  if (!password) {
    return apiValidation("Administrator password is required to save changes.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return apiValidation("Authentication is temporarily unavailable.", 503);
  }
  const verifyClient = createSupabaseClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await verifyClient.auth.signInWithPassword({ email, password });
  if (error) {
    return apiValidation("Incorrect administrator password.", 403);
  }
  return null;
}
