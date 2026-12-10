import { logoutAction } from "@/app/actions/auth";
export function LogoutButton() {
  return <form action={logoutAction}><button type="submit" className="rounded-md border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:border-brand-500 hover:text-brand-800">Sign out</button></form>;
}