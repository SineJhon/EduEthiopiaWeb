import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";

export default function LoginPage() {
  return <AuthPanel eyebrow="Welcome back" title="Sign in to EduEthiopia." description="Your student sign-in experience will be connected in a later phase." note="Sign-in is not active yet. No credentials are collected or sent from this placeholder." footer={<div className="flex flex-wrap gap-x-6 gap-y-3 text-sm"><Link className="font-semibold text-brand-700 hover:text-brand-900" href="/forgot-password">Forgot password?</Link><Link className="font-semibold text-brand-700 hover:text-brand-900" href="/register">Create an account</Link></div>} />;
}