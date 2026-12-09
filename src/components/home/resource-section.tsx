import type { LucideIcon } from "lucide-react";
import { BookOpenText, BrainCircuit, ClipboardCheck, FileText, GraduationCap, NotebookTabs } from "lucide-react";

const resources: { icon: LucideIcon; title: string; description: string }[] = [
  { icon: NotebookTabs, title: "Study notes", description: "Clear notes to help make key ideas easier to review." },
  { icon: GraduationCap, title: "Learning modules", description: "Course materials arranged by level and subject." },
  { icon: FileText, title: "Midterms and finals", description: "Examination resources to support your preparation." },
  { icon: ClipboardCheck, title: "Practice and quizzes", description: "Questions that help you test and strengthen your understanding." },
  { icon: BrainCircuit, title: "AI study assistance", description: "An additional study aid for working through learning questions." },
  { icon: BookOpenText, title: "One learning space", description: "A more organized way to find the resources you need." },
];

export function ResourceSection() {
  return (
    <section id="resources" className="scroll-mt-28 border-y border-line bg-white" aria-labelledby="resources-title">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-5 md:grid-cols-[0.9fr_1.1fr] md:items-end">
          <div><p className="text-xs font-bold uppercase tracking-[0.19em] text-brand-700">Learning resources</p><h2 id="resources-title" className="mt-3 max-w-xl font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Good tools for every part of studying.</h2></div>
          <p className="max-w-xl text-sm leading-6 text-muted md:justify-self-end">EduEthiopia brings together the materials and practice that students use throughout their university journey.</p>
        </div>
        <div className="mt-10 grid gap-x-8 md:grid-cols-2 lg:grid-cols-3">
          {resources.map(({ icon: Icon, title, description }, index) => (
            <article key={title} className={`flex gap-4 border-t border-line py-6 ${index >= 3 ? "lg:border-b" : ""}`}>
              <span className="grid size-11 shrink-0 place-items-center bg-brand-50 text-brand-700"><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
              <div><h3 className="font-display text-lg font-semibold text-ink">{title}</h3><p className="mt-2 max-w-sm text-sm leading-6 text-muted">{description}</p></div>
            </article>
          ))}
        </div>
        <p className="mt-5 max-w-3xl text-xs leading-5 text-muted">Learning materials are part of the existing EduEthiopia experience. Student accounts and resource access are not yet connected on this new website.</p>
      </div>
    </section>
  );
}