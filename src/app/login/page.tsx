import { AuthPanel } from "@/components/auth-panel";
import { LoginForm } from "@/components/auth/login-form";
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const message = params.error === "auth_callback" ? "That email link is invalid or expired. Request a new link and try again." : "";
  const next = typeof params.next === "string" ? params.next : "/dashboard";
  return <AuthPanel eyebrow="Welcome back" title="Sign in to EduEthiopia." description="Use your student account to continue." note="Your account is managed securely by Supabase Auth."><LoginForm initialMessage={message} next={next} /></AuthPanel>;
}