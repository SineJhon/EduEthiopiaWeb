import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { RegisterForm } from "@/components/auth/register-form";
import { createClient } from "@/lib/supabase/server";
export default async function RegisterPage() {
  let universities: { id: string; name: string }[] = [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("universities").select("id,name").eq("active", true).order("name");
    if (!error && data) universities = data;
  } catch { /* Show the setup state when project configuration is missing. */ }
  const ready = universities.length > 0;
  return <AuthPanel eyebrow="A good place to begin" title="Create your student account." description="Set up your profile to get started." note={ready ? "Your profile is created as a student. Paid access is not granted during registration." : "The university catalog is not available yet. Apply the reviewed Supabase migration, then reload this page."} footer={<p className="text-sm text-muted">Already registered? <Link className="font-semibold text-brand-700 hover:text-brand-900" href="/login">Sign in</Link></p>}>{ready && <RegisterForm universities={universities} />}</AuthPanel>;
}