import Link from "next/link";
import { Brand } from "@/components/brand";

const links = [
  { href: "/", label: "Home" },
  { href: "/#resources", label: "Learning resources" },
  { href: "/#about", label: "About" },
  { href: "/login", label: "Login" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-3.5 sm:px-8">
        <Brand />
        <Link href="/register" className="order-2 rounded-md bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:order-3">Get Started</Link>
        <nav aria-label="Main navigation" className="order-3 flex w-full items-center justify-between gap-3 border-t border-line pt-3 text-sm sm:order-2 sm:w-auto sm:justify-center sm:gap-7 sm:border-0 sm:pt-0">
          {links.map((link) => <Link key={link.label} className="whitespace-nowrap font-medium text-muted transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600" href={link.href}>{link.label}</Link>)}
        </nav>
      </div>
    </header>
  );
}