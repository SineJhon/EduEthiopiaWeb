import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/server";
export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || typeof userId !== "string") redirect("/login?next=%2Fdashboard");
  const { data: profile, error } = await supabase.from("profiles").select("full_name,email,university_id").eq("id", userId).maybeSingle();
  let universityName: string | null = null;
  if (profile) {
    const { data: university } = await supabase.from("universities").select("name").eq("id", profile.university_id).maybeSingle();
    universityName = university?.name ?? null;
  }
  return <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-12 sm:px-8 sm:py-16">
    <div className="flex flex-wrap items-start justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">Student space</p><h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">Your learning dashboard</h1><p className="mt-4 text-base leading-7 text-muted">Welcome to EduEthiopia.</p></div><LogoutButton /></div>
    {profile ? <section className="mt-9 max-w-2xl border border-line bg-white p-6 shadow-soft sm:p-8" aria-labelledby="profile-title"><h2 id="profile-title" className="font-display text-xl font-semibold text-ink">Your profile</h2><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-muted">Full name</dt><dd className="mt-1 font-medium text-ink">{profile.full_name}</dd></div><div><dt className="text-muted">Email</dt><dd className="mt-1 font-medium text-ink">{profile.email}</dd></div><div><dt className="text-muted">University</dt><dd className="mt-1 font-medium text-ink">{universityName ?? "Not available"}</dd></div></dl></section> : <section className="mt-9 max-w-2xl border border-amber-200 bg-amber-50 p-6 text-sm leading-6 text-amber-950" role="status"><h2 className="font-semibold">Profile setup is not complete</h2><p className="mt-2">{error ? "The profile table is unavailable. Apply the reviewed Supabase migration before using student profiles." : "No profile was found for this account. Contact the site administrator for help."}</p></section>}
  </main>;
}