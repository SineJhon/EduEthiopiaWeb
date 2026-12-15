import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminAuthExperience } from "@/components/auth/admin-auth-experience";
import { AuthLoading } from "@/components/auth/auth-loading";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";
import { I18nProvider } from "@/lib/i18n/provider";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return <Suspense fallback={<AuthLoading/>}><LoginContent searchParams={searchParams}/></Suspense>;
}

async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  if (params.error === "admin_required") redirect("/login?error=auth_callback");
  const next = typeof params.next === "string" ? params.next : "/admin";
  const destination = next === "/admin" || next.startsWith("/admin/") ? next : "/admin";
  try {
    await requireAdmin();
    redirect(destination);
  } catch (error) {
    if (!(error instanceof AdminAuthorizationError)) throw error;
  }
  return <I18nProvider><AdminAuthExperience next={next} initialView={params.view === "forgot" ? "forgot" : "signin"} callbackError={params.error === "auth_callback"} /></I18nProvider>;
}
