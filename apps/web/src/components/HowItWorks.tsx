import { landingContent } from "../content/landing";
import { Reveal, SectionHeading } from "./ui/Section";

export function HowItWorks() {
  const { howItWorks } = landingContent;
  return (
    <section className="section-shell section-block" aria-labelledby="how-title">
      <SectionHeading
        id="how-title"
        eyebrow={howItWorks.eyebrow}
        title={howItWorks.title}
        centered
      />
      <div className="steps-grid">
        {howItWorks.steps.map((step, index) => (
          <Reveal className="step-card" key={step.title}>
            <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
