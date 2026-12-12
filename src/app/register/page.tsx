import { AuthPanel } from "@/components/auth-panel";

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const params = await searchParams;
  const note = params.confirmed === "1"
    ? "Your email is confirmed. Continue by signing in through the EduEthiopia Android app."
    : "Student registration and sign-in are available only in the EduEthiopia Android app. This website is for administrators.";
  return <AuthPanel eyebrow="Student app" title="Continue in EduEthiopia for Android." description="The Android app is the student-facing platform for account registration, sign-in, and learning." note={note} />;
}
