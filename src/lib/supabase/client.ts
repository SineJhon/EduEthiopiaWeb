import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

let browserClient: SupabaseClient<Database> | undefined;
let browserClientRemember: boolean | undefined;

export function createClient(keepSignedIn?: boolean) {
  if (!browserClient || (keepSignedIn !== undefined && browserClientRemember !== keepSignedIn)) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase public configuration is missing.");
    browserClient = createBrowserClient<Database>(url, key, keepSignedIn === undefined ? undefined : {
      isSingleton: false,
      cookieOptions: { maxAge: keepSignedIn ? 60 * 60 * 24 * 30 : 60 * 60 * 4 },
    });
    browserClientRemember = keepSignedIn;
  }
  return browserClient;
}
