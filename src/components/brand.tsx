import Link from "next/link";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" aria-label="EduEthiopia home" className="inline-flex items-center gap-3 font-semibold tracking-tight">
      <span className={`grid size-10 place-items-center rounded-xl text-lg font-bold ${light ? "bg-white text-brand-700" : "bg-brand-700 text-white"}`} aria-hidden="true">E</span>
      <span className={light ? "text-white" : "text-ink"}>Edu<span className={light ? "text-white/75" : "text-brand-700"}>Ethiopia</span></span>
    </Link>
  );
}