import { requireAdmin } from "@/lib/auth/admin";
import { AdminOperations } from "@/components/admin/admin-operations";

export default async function AdminPaymentApplicationsPage() {
  await requireAdmin();
  return <AdminOperations section="payment-applications" />;
}
