import { AuthPanel } from "@/components/auth-panel";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
export default function ForgotPasswordPage() {
  return (
    <AuthPanel
      eyebrow={{ en: "Administrator recovery", am: "የአስተዳዳሪ ማስመለሻ" }}
      title={{ en: "Recover administrator access.", am: "የአስተዳዳሪ መዳረሻን ያስመልሱ።" }}
      description={{
        en: "Request a secure password recovery link for an administrator account.",
        am: "ለአስተዳዳሪ መለያ ደህንነቱ የተጠበቀ የይለፍ ቃል ማስመለሻ አገናኝ ይጠይቁ።",
      }}
      note={{
        en: "Student password recovery is handled in the Android app.",
        am: "የተማሪ የይለፍ ቃል ማስመለስ በAndroid መተግበሪያ ውስጥ ይከናወናል።",
      }}
      footerHref="/login"
      footerText={{ en: "Back to administrator sign in", am: "ወደ አስተዳዳሪ መግቢያ ተመለስ" }}
    >
      <ForgotPasswordForm />
    </AuthPanel>
  );
}
