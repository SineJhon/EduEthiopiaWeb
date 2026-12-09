import { Compass, Layers3, MapPinned } from "lucide-react";

const benefits = [
  { icon: Layers3, title: "Less searching, more studying", text: "Keep notes, modules and practice resources organized around the subjects you are working on." },
  { icon: MapPinned, title: "Made for local university life", text: "A learning platform shaped for students studying across Ethiopia’s universities and programs." },
  { icon: Compass, title: "Support for each study stage", text: "Move from reviewing a topic to practicing it and preparing for examinations." },
];

export function BenefitsSection() {
  return (
    <section id="about" className="scroll-mt-28 bg-brand-50" aria-labelledby="benefits-title">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.19em] text-brand-700">Why EduEthiopia</p><h2 id="benefits-title" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">A little more clarity in your learning day.</h2><p className="mt-4 text-sm leading-6 text-muted">When useful resources are easier to find, it is easier to focus on the work that matters.</p></div>
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          {benefits.map(({ icon: Icon, title, text }) => <article key={title} className="border-t border-brand-100 pt-5"><Icon size={23} strokeWidth={1.7} className="text-brand-700" aria-hidden="true" /><h3 className="mt-5 font-display text-lg font-semibold text-ink">{title}</h3><p className="mt-2 text-sm leading-6 text-muted">{text}</p></article>)}
        </div>
      </div>
    </section>
  );
}