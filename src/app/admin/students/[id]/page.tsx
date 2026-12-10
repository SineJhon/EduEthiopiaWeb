import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, GraduationCap, Mail, UserRound } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { getStudentDetails } from "@/lib/admin/students";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function registrationDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeStyle: "short" }).format(new Date(value));
}

export default async function StudentDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, admin] = await Promise.all([params, requireAdmin()]);
  if (!UUID_PATTERN.test(id)) notFound();
  const student = await getStudentDetails(admin.supabase, id);
  if (!student) notFound();

  return (
    <main className="admin-content admin-students" aria-labelledby="student-details-title">
      <Link className="admin-student-back-link" href="/admin/students"><ArrowLeft size={16} aria-hidden="true" /> Back to students</Link>
      <header className="admin-students-heading admin-student-detail-heading">
        <div><p className="admin-eyebrow">Administration / Students / Profile</p><h1 id="student-details-title">{student.full_name}</h1><p>Read-only profile and registration information.</p></div>
        <span className="admin-student-detail-badge"><UserRound size={16} aria-hidden="true" /> Student profile</span>
      </header>
      <section className="admin-student-detail-card" aria-labelledby="student-profile-information">
        <div className="admin-student-detail-card-heading">
          <span className="admin-student-detail-avatar" aria-hidden="true">{student.full_name.trim().charAt(0).toLocaleUpperCase("en")}</span>
          <div><p className="admin-section-kicker">Profile information</p><h2 id="student-profile-information">{student.full_name}</h2></div>
        </div>
        <dl className="admin-student-details-list">
          <div><dt><Mail size={16} aria-hidden="true" /> Email</dt><dd><a href={`mailto:${student.email}`}>{student.email}</a></dd></div>
          <div><dt><GraduationCap size={17} aria-hidden="true" /> University</dt><dd>{student.university_name}</dd></div>
          <div><dt><CalendarDays size={16} aria-hidden="true" /> Registered</dt><dd><time dateTime={student.created_at}>{registrationDate(student.created_at)}</time></dd></div>
        </dl>
      </section>
      <p className="admin-student-privacy-note">Only profile fields needed for student support are displayed. Account credentials and other authentication data are not accessible here.</p>
    </main>
  );
}
