import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { createClient } from "@/lib/supabase/server";
export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/login?error=auth_callback");
  return <AuthPanel eyebrow="Secure account recovery" title="Choose a new password." description="Use at least 10 characters for your new password." note="This page requires the authenticated session from your recovery link." footer={<Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" href="/login">Back to sign in</Link>}><ResetPasswordForm /></AuthPanel>;
}