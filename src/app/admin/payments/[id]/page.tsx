import { requireAdmin } from "@/lib/auth/admin";
import { PaymentReview } from "@/components/admin/payment-review";

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  return <PaymentReview id={id} />;
}
