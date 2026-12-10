import "server-only";

import { createClient } from "@/lib/supabase/server";

export type AdminAuthorizationFailure = "unauthenticated" | "forbidden" | "unavailable";

export class AdminAuthorizationError extends Error {
  constructor(readonly code: AdminAuthorizationFailure) {
    super(`Admin authorization failed: ${code}`);
    this.name = "AdminAuthorizationError";
  }
}

export async function requireAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || typeof userId !== "string") {
    throw new AdminAuthorizationError("unauthenticated");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw new AdminAuthorizationError("unavailable");
  }

  if (profile?.role !== "admin") {
    throw new AdminAuthorizationError("forbidden");
  }

  return { userId, supabase };
}
