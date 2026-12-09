import { BookMarked, CircleUserRound, LibraryBig, University } from "lucide-react";

const steps = [
  { icon: CircleUserRound, title: "Create an account", text: "Set up your student profile." },
  { icon: University, title: "Select your university", text: "Choose your university and learning path." },
  { icon: LibraryBig, title: "Find resources", text: "Explore materials available for your studies." },
  { icon: BookMarked, title: "Study and practice", text: "Review topics and test your understanding." },
];

export function JourneySection() {
  return (
    <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20" aria-labelledby="journey-title">
      <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.19em] text-brand-700">How it works</p><h2 id="journey-title" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">A clear path from sign-up to study time.</h2></div>
      <ol className="mt-10 grid gap-0 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <li key={title} className="relative border-t border-line py-6 pr-5 sm:pr-7">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center bg-brand-50 text-brand-700"><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span><span className="text-xs font-bold tracking-[0.14em] text-brand-700">0{index + 1}</span></div>
            <h3 className="mt-5 font-display text-lg font-semibold text-ink">{title}</h3><p className="mt-2 text-sm leading-6 text-muted">{text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs leading-5 text-muted">This is the intended student journey. Account creation and online resource access are not active on this website yet.</p>
    </section>
  );
}