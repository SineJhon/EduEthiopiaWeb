import { requireStudentPage } from "@/lib/auth/student";
import { StudentPortal } from "@/components/student/student-portal";
export default async function StudentPaymentsPage() { await requireStudentPage(); return <StudentPortal section="payments" />; }
