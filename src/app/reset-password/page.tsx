import { cookies } from "next/headers";
import { Suspense } from "react";
import { AdminAuthExperience } from "@/components/auth/admin-auth-experience";
import { AuthLoading } from "@/components/auth/auth-loading";
import { I18nProvider } from "@/lib/i18n/provider";

export default function ResetPasswordPage() {
  return <Suspense fallback={<AuthLoading/>}><ResetPasswordContent/></Suspense>;
}

async function ResetPasswordContent() {
  const recovery = (await cookies()).get("edu_admin_recovery")?.value === "1";
  return <I18nProvider><AdminAuthExperience reset recovery={recovery} /></I18nProvider>;
}
