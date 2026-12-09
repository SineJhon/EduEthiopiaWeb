import Link from "next/link";

type AuthPanelProps = {
  eyebrow: string;
  title: string;
  description: string;
  note: string;
  footer?: React.ReactNode;
};

export function AuthPanel({ eyebrow, title, description, note, footer }: AuthPanelProps) {
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 place-items-center px-5 py-12 sm:px-8 sm:py-16">
      <section className="grid w-full overflow-hidden rounded-3xl border border-line bg-white shadow-soft md:grid-cols-[0.85fr_1.15fr]">
        <div className="hidden flex-col justify-between bg-brand-800 p-10 text-white md:flex">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-white/65">{eyebrow}</p>
            <h1 className="mt-6 max-w-sm font-display text-4xl font-semibold leading-tight">Learning grows one good step at a time.</h1>
          </div>
          <p className="max-w-xs text-sm leading-6 text-white/70">Made for the ambitions and everyday study life of Ethiopian university students.</p>
        </div>
        <div className="p-6 sm:p-10 lg:p-14">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700 md:hidden">EduEthiopia</p>
          <p className="hidden text-xs font-bold uppercase tracking-[0.18em] text-brand-700 md:block">{eyebrow}</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">{description}</p>
          <div className="mt-8 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm leading-6 text-brand-900" role="status">{note}</div>
          <div className="mt-8">{footer ?? <Link className="font-semibold text-brand-700 hover:text-brand-900" href="/">Back to home</Link>}</div>
        </div>
      </section>
    </main>
  );
}