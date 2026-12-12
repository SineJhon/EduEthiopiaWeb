import { AuthPanel } from "@/components/auth-panel";
import { LoginForm } from "@/components/auth/login-form";
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const message = params.error === "auth_callback"
    ? "That recovery link is invalid or expired. Request a new administrator link."
    : params.error === "admin_required"
      ? "Administrator access is required for the management console."
      : "";
  const next = typeof params.next === "string" ? params.next : "/admin";
  return <AuthPanel eyebrow="Administrator access" title="Sign in to the management console." description="Use an administrator account to manage EduEthiopia." note="Student sign-in is available only in the EduEthiopia Android app."><LoginForm initialMessage={message} next={next} /></AuthPanel>;
}
