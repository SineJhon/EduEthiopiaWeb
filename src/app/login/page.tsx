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
  return (
    <AuthPanel
      eyebrow={{ en: "Administrator access", am: "የአስተዳዳሪ መዳረሻ" }}
      title={{ en: "Sign in to the management console.", am: "ወደ አስተዳደር ኮንሶሉ ይግቡ።" }}
      description={{ en: "Use an administrator account to manage EduEthiopia.", am: "EduEthiopiaን ለማስተዳደር የአስተዳዳሪ መለያ ይጠቀሙ።" }}
      note={{ en: "Student sign-in is available only in the EduEthiopia Android app.", am: "የተማሪ መግቢያ የሚገኘው በEduEthiopia Android መተግበሪያ ውስጥ ብቻ ነው።" }}
    >
      <LoginForm initialMessage={message} next={next} />
    </AuthPanel>
  );
}
