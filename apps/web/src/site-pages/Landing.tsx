import { Affiliate } from "../components/Affiliate";
import { Features } from "../components/Features";
import { Faq } from "../components/Faq";
import { FinalCta } from "../components/FinalCta";
import { HighlightsStrip } from "../components/HighlightsStrip";
import { Hero } from "../components/Hero";
import { HowItWorks } from "../components/HowItWorks";
import { LearningPath } from "../components/LearningPath";
import { Packages } from "../components/Packages";

export function LandingPage() {
  return (
    <main>
      <Hero />
      <HighlightsStrip />
      <Features />
      <LearningPath />
      <Packages />
      <HowItWorks />
      <Affiliate />
      <Faq />
      <FinalCta />
    </main>
  );
}
