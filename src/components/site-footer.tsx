import Link from "next/link";
import { Brand } from "@/components/brand";

const footerLinks = [
  { href: "/", label: "Home" },
  { href: "/#resources", label: "Learning resources" },
  { href: "/#about", label: "About" },
  { href: "/login", label: "Administrator login" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-7xl gap-9 px-5 py-10 sm:px-8 md:grid-cols-[1.2fr_1fr_1fr] md:py-12">
        <div>
          <Brand />
          <p className="mt-4 max-w-xs text-sm leading-6 text-muted">A thoughtful place for Ethiopian university students to study, practice, and keep moving forward.</p>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink">Explore</h2>
          <nav aria-label="Footer navigation" className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm">
            {footerLinks.map((link) => <Link key={link.label} className="text-muted transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" href={link.href}>{link.label}</Link>)}
          </nav>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink">Contact</h2>
          <p className="mt-4 text-sm text-muted">Contact information will be available soon.</p>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-7xl px-5 py-4 text-xs text-muted sm:px-8">© {new Date().getFullYear()} EduEthiopia <span aria-hidden="true">·</span> Learning with purpose</p>
      </div>
    </footer>
  );
}
