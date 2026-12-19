import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { PaymentReview } from "@/components/admin/payment-review";

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  await requireAdmin();
  const { id } = await params;
  return <PaymentReview id={id} />;
}
