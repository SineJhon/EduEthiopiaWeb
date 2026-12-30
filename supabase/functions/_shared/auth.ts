import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface AuthenticatedActor {
  userId: string;
  email: string;
  fullName: string;
  role: "admin" | "student";
  supabaseAdmin: SupabaseClient;
}

function getRequiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new HttpError(
      503,
      "service_unavailable",
      `Server configuration error: missing ${name}.`,
    );
  }
  return value;
}

export async function requireAuthenticatedActor(
  req: Request,
): Promise<AuthenticatedActor> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    throw new HttpError(
      401,
      "authentication_required",
      "Authentication is required.",
    );
  }

  const supabaseUrl = getRequiredEnv("SUPABASE_URL");
  const serviceRoleKey = getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY");

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(
    token,
  );

  if (userError || !userData?.user) {
    throw new HttpError(
      401,
      "authentication_required",
      "Your session is invalid or expired. Please sign in again.",
    );
  }

  const userId = userData.user.id;
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, role, email, full_name")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw new HttpError(
      503,
      "profile_unavailable",
      "Unable to verify account profile.",
    );
  }

  if (!profile) {
    throw new HttpError(
      403,
      "profile_required",
      "A valid account profile is required.",
    );
  }

  return {
    userId,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role === "admin" ? "admin" : "student",
    supabaseAdmin,
  };
}

export async function requireAdminActor(
  req: Request,
): Promise<AuthenticatedActor> {
  const actor = await requireAuthenticatedActor(req);
  if (actor.role !== "admin") {
    throw new HttpError(
      403,
      "forbidden",
      "Administrator access is required.",
    );
  }
  return actor;
}

export async function hasApprovedEntitlement(
  supabaseAdmin: SupabaseClient,
  userId: string,
  role: "admin" | "student",
): Promise<boolean> {
  if (role === "admin") {
    return true;
  }

  const { data, error } = await supabaseAdmin
    .from("student_entitlements")
    .select("id")
    .eq("profile_id", userId)
    .eq("scope", "whole_platform")
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new HttpError(
      503,
      "entitlement_check_failed",
      "Unable to verify student entitlement.",
    );
  }

  return Boolean(data?.id);
}
