import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { AdminAuthorizationError, requireAdmin } from "@/lib/auth/admin";
export default async function ResetPasswordPage() {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AdminAuthorizationError) redirect("/login?error=admin_required");
    throw error;
  }
  return (
    <AuthPanel
      eyebrow={{ en: "Administrator recovery", am: "የአስተዳዳሪ ማስመለሻ" }}
      title={{ en: "Choose a new password.", am: "አዲስ የይለፍ ቃል ይምረጡ።" }}
      description={{ en: "Use at least 10 characters for your new password.", am: "ለአዲሱ የይለፍ ቃልዎ ቢያንስ 10 ቁምፊዎችን ይጠቀሙ።" }}
      note={{ en: "This page is available only to an authenticated administrator.", am: "ይህ ገጽ የሚገኘው ለተረጋገጠ አስተዳዳሪ ብቻ ነው።" }}
      footerHref="/login"
      footerText={{ en: "Back to administrator sign in", am: "ወደ አስተዳዳሪ መግቢያ ተመለስ" }}
    >
      <ResetPasswordForm />
    </AuthPanel>
  );
}
