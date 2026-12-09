import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";

export default function ForgotPasswordPage() {
  return <AuthPanel eyebrow="Account recovery" title="Let’s get you back to learning." description="Password recovery will use the configured authentication provider once account flows are implemented." note="Recovery is not active yet. No email address is submitted from this placeholder." footer={<Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" href="/login">Back to sign in</Link>} />;
}