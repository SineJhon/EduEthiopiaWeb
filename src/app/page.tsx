import { BenefitsSection } from "@/components/home/benefits-section";
import { HeroSection } from "@/components/home/hero-section";
import { JoinSection } from "@/components/home/join-section";
import { JourneySection } from "@/components/home/journey-section";
import { ResourceSection } from "@/components/home/resource-section";

export default function Home() {
  return (
    <main className="flex-1">
      <HeroSection />
      <ResourceSection />
      <JourneySection />
      <BenefitsSection />
      <JoinSection />
    </main>
  );
}