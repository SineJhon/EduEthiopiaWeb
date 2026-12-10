import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireStudentPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (error || typeof id !== "string") redirect("/login?next=%2Fdashboard");
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
  if (profileError) throw new Error("Student authorization is temporarily unavailable.");
  if (!profile || profile.role !== "student") redirect(profile?.role === "admin" ? "/admin" : "/login");
  return { supabase, userId: id };
}
