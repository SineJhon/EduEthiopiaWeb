import Link from "next/link";
import Image from "next/image";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" aria-label="EduEthiopia home" className="inline-flex items-center gap-3 font-semibold tracking-tight">
      <span className={`relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border ${light ? "border-white/20 bg-white" : "border-line bg-white"}`} aria-hidden="true">
        <Image src="/edu-ethiopia-logo.jpg" alt="" fill sizes="40px" className="object-cover" priority />
      </span>
      <span className={light ? "text-white" : "text-ink"}>Edu<span className={light ? "text-white/75" : "text-brand-700"}>Ethiopia</span></span>
    </Link>
  );
}
