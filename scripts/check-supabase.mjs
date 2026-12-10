import { readFile } from "node:fs/promises";

const envText = await readFile(new URL("../.env.local", import.meta.url), "utf8").catch(() => "");
const values = Object.fromEntries(envText.split(/\r?\n/).map((line) => {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  return match ? [match[1], match[2].replace(/^['"]|['"]$/g, "")] : null;
}).filter(Boolean));
const urlValue = values.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!urlValue || !publishableKey) {
  console.error("Supabase configuration is missing from .env.local.");
  process.exit(1);
}
let endpoint;
try {
  const projectUrl = new URL(urlValue);
  if (projectUrl.protocol !== "https:" || projectUrl.pathname !== "/") throw new Error();
  endpoint = new URL("/auth/v1/health", projectUrl);
} catch {
  console.error("Supabase URL must be an HTTPS project root URL.");
  process.exit(1);
}
try {
  const response = await fetch(endpoint, { headers: { apikey: publishableKey }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    console.error(`Supabase Auth health check failed (HTTP ${response.status}); credentials were not printed.`);
    process.exit(1);
  }
  console.log("Supabase Auth endpoint is reachable and accepted the publishable key (HTTP 200).");
  console.log("No users or database records were created or queried.");
} catch {
  console.error("Could not reach Supabase Auth health endpoint; credentials were not printed.");
  process.exit(1);
}