import { notFound } from "next/navigation";
import {
  BookOpen,
  Building2,
  CreditCard,
  MessageSquare,
  ScrollText,
  UsersRound,
} from "lucide-react";
import { AdminModulePlaceholder } from "@/components/admin/admin-module-placeholder";

const sections = {
  students: {
    title: "Students",
    description: "Student administration is being prepared with a privacy-scoped data access model.",
    icon: UsersRound,
  },
  payments: {
    title: "Payments",
    description: "Payment request and receipt review are not implemented in this phase.",
    icon: CreditCard,
  },
  content: {
    title: "Educational content",
    description: "Content organization and publishing controls will be introduced in a later phase.",
    icon: BookOpen,
  },
  universities: {
    title: "Universities",
    description: "The registration catalogue exists; management controls are not connected here.",
    icon: Building2,
  },
  support: {
    title: "Complaints & support",
    description: "No support records or complaint workflows are connected to this dashboard.",
    icon: MessageSquare,
  },
  "audit-logs": {
    title: "Audit logs",
    description: "Audit history will be shown after its schema is applied and trusted event recording is implemented.",
    icon: ScrollText,
  },
} as const;

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const sectionContent = sections[section as keyof typeof sections];
  if (!sectionContent) notFound();

  return <AdminModulePlaceholder {...sectionContent} />;
}
