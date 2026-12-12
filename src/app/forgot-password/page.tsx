import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
export default function ForgotPasswordPage() {
  return <AuthPanel eyebrow="Administrator recovery" title="Recover administrator access." description="Request a secure password recovery link for an administrator account." note="Student password recovery is handled in the Android app." footer={<Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" href="/login">Back to administrator sign in</Link>}><ForgotPasswordForm /></AuthPanel>;
}
