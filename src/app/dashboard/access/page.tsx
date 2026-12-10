import { requireStudentPage } from "@/lib/auth/student";
import { StudentPortal } from "@/components/student/student-portal";
export default async function StudentAccessPage() { await requireStudentPage(); return <StudentPortal section="access" />; }
