"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  Building2,
  CreditCard,
  Landmark,
  KeyRound,
  Settings2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScrollText,
  Sun,
  UsersRound,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";

const navigation = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, ready: true },
  { label: "Students", href: "/admin/students", icon: UsersRound, ready: true },
  { label: "Universities", href: "/admin/universities", icon: Building2, ready: true },
  { label: "Payments", href: "/admin/payments", icon: CreditCard, ready: true },
  { label: "Full access", href: "/admin/access", icon: KeyRound, ready: true },
  { label: "Payment accounts", href: "/admin/settings", icon: Landmark, ready: true },
  { label: "Content management", href: "/admin/content", icon: BookOpen, ready: true },
  { label: "Audit logs", href: "/admin/audit-logs", icon: ScrollText, ready: true },
  { label: "Administrator settings", href: "/admin/admin-settings", icon: Settings2, ready: false },
];

function initialsFor(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "A";
}

const themeChangeEvent = "eduethiopia-admin-theme-change";

function subscribeToTheme(onChange: () => void) {
  window.addEventListener(themeChangeEvent, onChange);
  return () => window.removeEventListener(themeChangeEvent, onChange);
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.dataset.adminTheme === "dark" ? "dark" : "light";
}

function getThemeServerSnapshot(): "light" | "dark" {
  return "light";
}

function setAdminTheme(theme: "light" | "dark") {
  document.documentElement.dataset.adminTheme = theme;
  window.localStorage.setItem("eduethiopia-admin-theme", theme);
  window.dispatchEvent(new Event(themeChangeEvent));
}

function AdminThemeInitializer() {
  useEffect(() => {
    const stored = window.localStorage.getItem("eduethiopia-admin-theme");
    const resolved =
      stored === "light" || stored === "dark"
        ? stored
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";

    document.documentElement.dataset.adminTheme = resolved;
    window.dispatchEvent(new Event(themeChangeEvent));
  }, []);

  return null;
}

function AdminThemeButton() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getThemeServerSnapshot,
  );

  function toggleTheme() {
    setAdminTheme(theme === "dark" ? "light" : "dark");
  }

  return (
    <button
      type="button"
      className="admin-icon-button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
    >
      {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </button>
  );
}

function NavigationLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin navigation">
      <p className="admin-nav-heading">Workspace</p>
      <ul className="admin-nav-list">
        {navigation.map(({ label, href, icon: Icon, ready }) => {
          const active =
            href === "/admin"
              ? pathname === href
              : pathname === href || pathname.startsWith(href + "/");

          return (
            <li key={href}>
              {ready ? <Link
                href={href}
                prefetch={false}
                onClick={onNavigate}
                className="admin-nav-link"
                aria-current={active ? "page" : undefined}
              >
                <span className="admin-nav-icon"><Icon size={18} aria-hidden="true" /></span>
                <span>{label}</span>
              </Link> : <span className="admin-nav-link admin-nav-link-disabled" aria-disabled="true" title="Coming in a later stage">
                <span className="admin-nav-icon"><Icon size={18} aria-hidden="true" /></span>
                <span>{label}</span><span className="admin-nav-soon">Later</span>
              </span>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SignOutControl({ mobile = false }: { mobile?: boolean }) {
  return (
    <form action={logoutAction} className={mobile ? "admin-mobile-signout" : "admin-sidebar-signout"}>
      <button type="submit" className="admin-signout-button">
        <LogOut size={17} aria-hidden="true" />
        <span>Sign out</span>
      </button>
    </form>
  );
}

export function AdminNavigation({
  displayName,
  email,
  children,
}: {
  displayName: string;
  email: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const initials = initialsFor(displayName);

  return (
    <div className="admin-frame">
      <AdminThemeInitializer />
      <a className="admin-skip-link" href="#admin-main">Skip to main content</a>

      <aside className="admin-sidebar" aria-label="Administration sidebar">
        <Link className="admin-brand" href="/admin" aria-label="EduEthiopia admin overview">
          <Image src="/edu-ethiopia-logo.jpg" alt="" width={48} height={48} priority />
          <span className="admin-brand-copy">
            <strong>EduEthiopia</strong>
            <span>ADMINISTRATION</span>
          </span>
        </Link>

        <div className="admin-sidebar-profile">
          <span className="admin-avatar" aria-hidden="true">{initials}</span>
          <span className="admin-profile-copy">
            <strong>{displayName}</strong>
            <span>{email}</span>
            <span className="admin-role-label">Administrator</span>
          </span>
        </div>

        <NavigationLinks pathname={pathname} />

        <div className="admin-sidebar-bottom">
          <p>Secure administration workspace</p>
          <SignOutControl />
        </div>
      </aside>

      <div className="admin-main-column">
        <header className="admin-topbar">
          <div className="admin-mobile-brand">
            <Link href="/admin" aria-label="EduEthiopia admin overview">
              <Image src="/edu-ethiopia-logo.jpg" alt="" width={38} height={38} priority />
              <span>EduEthiopia</span>
            </Link>
          </div>

          <div className="admin-topbar-context">
            <span className="admin-status-dot" aria-hidden="true" />
            <span>Administration workspace</span>
          </div>

          <div className="admin-topbar-actions">
            <span className="admin-topbar-profile">
              <span className="admin-avatar admin-avatar-small" aria-hidden="true">{initials}</span>
              <span>{displayName}</span>
            </span>
            <AdminThemeButton />
            <button
              type="button"
              className="admin-icon-button admin-mobile-menu-button"
              aria-expanded={mobileOpen}
              aria-controls="admin-mobile-navigation"
              aria-label={mobileOpen ? "Close admin navigation" : "Open admin navigation"}
              onClick={() => setMobileOpen((open) => !open)}
            >
              {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
        </header>

        {mobileOpen && (
          <div className="admin-mobile-navigation" id="admin-mobile-navigation">
            <div className="admin-mobile-profile">
              <span className="admin-avatar" aria-hidden="true">{initials}</span>
              <span className="admin-profile-copy">
                <strong>{displayName}</strong>
                <span>{email}</span>
                <span className="admin-role-label">Administrator</span>
              </span>
            </div>
            <NavigationLinks pathname={pathname} onNavigate={() => setMobileOpen(false)} />
            <SignOutControl mobile />
          </div>
        )}

        <div className="admin-page-content" id="admin-main">{children}</div>
      </div>
    </div>
  );
}
