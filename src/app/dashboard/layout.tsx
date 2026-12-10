import Link from "next/link";
export default function StudentDashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="flex min-h-screen flex-col"><nav aria-label="Student dashboard" className="border-b border-line bg-white px-5 py-3"><div className="mx-auto flex max-w-6xl flex-wrap gap-5 text-sm font-semibold"><Link href="/dashboard">Profile</Link><Link href="/dashboard/access">Access</Link><Link href="/dashboard/payments">Payments</Link><Link href="/dashboard/content">Learning resources</Link></div></nav>{children}</div>;
}
