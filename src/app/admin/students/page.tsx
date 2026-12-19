import { requireAdmin } from "@/lib/auth/admin";
import { getStudentDirectory } from "@/lib/admin/students";
import { StudentDirectory } from "@/components/admin/student-directory";
import { connection } from "next/server";

const PAGE_SIZE = 25;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  searchParams: Promise<{ search?: string | string[]; university?: string | string[]; page?: string | string[]; from?: string | string[]; to?: string | string[]; access?: string | string[]; payment?: string | string[] }>;
}) {
  await connection();
  const [admin, params] = await Promise.all([requireAdmin(), searchParams]);
  const search = scalar(params.search).trim().slice(0, 100);
  const requestedUniversity = scalar(params.university);
  const universityId = UUID_PATTERN.test(requestedUniversity) ? requestedUniversity : "";
  const page = requestedPage(scalar(params.page));
  const from = /^\d{4}-\d{2}-\d{2}$/.test(scalar(params.from)) ? scalar(params.from) : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(scalar(params.to)) ? scalar(params.to) : "";
  const access = ["all", "with_access", "without_access"].includes(scalar(params.access)) ? scalar(params.access) : "all";
  const payment = ["all", "pending", "approved", "rejected", "needs_info", "none"].includes(scalar(params.payment)) ? scalar(params.payment) : "all";

  const [directory, universitiesResult] = await Promise.all([
    getStudentDirectory(admin.supabase, { page, pageSize: PAGE_SIZE, search, universityId: universityId || null, from: from || null, to: to || null, access, payment }),
    admin.supabase.from("universities").select("id,name").eq("active", true).order("name"),
  ]);

  if (universitiesResult.error) throw new Error("University filters are temporarily unavailable.");
  return <StudentDirectory directory={directory} search={search} universityId={universityId} universities={universitiesResult.data} filters={{from,to,access,payment}} />;
}
