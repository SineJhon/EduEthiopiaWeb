import { AuthPanel } from "@/components/auth-panel";

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const params = await searchParams;
  const note = params.confirmed === "1"
    ? {
        en: "Your email is confirmed. Continue by signing in through the EduEthiopia Android app.",
        am: "ኢሜይልዎ ተረጋግጧል። በEduEthiopia Android መተግበሪያ በኩል በመግባት ይቀጥሉ።",
      }
    : {
        en: "Student registration and sign-in are available only in the EduEthiopia Android app. This website is for administrators.",
        am: "የተማሪ ምዝገባ እና መግቢያ የሚገኙት በEduEthiopia Android መተግበሪያ ውስጥ ብቻ ነው። ይህ ድረ-ገጽ ለአስተዳዳሪዎች ነው።",
      };
  return (
    <AuthPanel
      eyebrow={{ en: "Student app", am: "የተማሪ መተግበሪያ" }}
      title={{ en: "Continue in EduEthiopia for Android.", am: "በEduEthiopia Android መተግበሪያ ይቀጥሉ።" }}
      description={{
        en: "The Android app is the student-facing platform for account registration, sign-in, and learning.",
        am: "የAndroid መተግበሪያው ለተማሪዎች መለያ ምዝገባ፣ መግቢያ እና መማሪያ የተዘጋጀ መድረክ ነው።",
      }}
      note={note}
    />
  );
}
