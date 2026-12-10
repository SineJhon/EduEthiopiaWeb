import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
export default function ForgotPasswordPage() {
  return <AuthPanel eyebrow="Account recovery" title="Let’s get you back to learning." description="Request a secure password recovery link for your student account." note="For privacy, the response does not reveal whether an email address has an account." footer={<Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" href="/login">Back to sign in</Link>}><ForgotPasswordForm /></AuthPanel>;
}