import { requireAdmin } from "@/lib/auth/admin";
import { getStudentDirectory } from "@/lib/admin/students";
import { StudentDirectory } from "@/components/admin/student-directory";

const PAGE_SIZE = 25;

function scalar(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

function requestedPage(value: string) {
  if (!/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string | string[]; page?: string | string[] }>;
}) {
  const [admin, params] = await Promise.all([requireAdmin(), searchParams]);
  const search = scalar(params.search).trim().slice(0, 100);
  const page = requestedPage(scalar(params.page));

  const directory = await getStudentDirectory(admin.supabase, {
    page,
    pageSize: PAGE_SIZE,
    search,
    universityId: null,
    from: null,
    to: null,
    access: "all",
    payment: "all",
  });

  return <StudentDirectory directory={directory} search={search} />;
}
