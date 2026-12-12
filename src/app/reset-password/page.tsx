import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";
export default async function ResetPasswordPage() {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AdminAuthorizationError) redirect("/login?error=admin_required");
    throw error;
  }
  return <AuthPanel eyebrow="Administrator recovery" title="Choose a new password." description="Use at least 10 characters for your new password." note="This page is available only to an authenticated administrator." footer={<Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" href="/login">Back to administrator sign in</Link>}><ResetPasswordForm /></AuthPanel>;
}
