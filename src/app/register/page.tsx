import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";

export default function RegisterPage() {
  return <AuthPanel eyebrow="A good place to begin" title="Create your student account." description="Registration and profile setup will be connected after the Supabase foundation is ready." note="Registration is not active yet. This page does not create accounts or store personal information." footer={<p className="text-sm text-muted">Already have an account? <Link className="font-semibold text-brand-700 hover:text-brand-900" href="/login">Sign in</Link></p>} />;
}