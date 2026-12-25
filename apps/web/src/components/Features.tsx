import {
  BookmarkCheck,
  BookOpenCheck,
  Lightbulb,
  MessageCircle,
  MonitorSmartphone,
  ShieldCheck,
} from "lucide-react";
import { landingContent } from "../content/landing";
import { Reveal, SectionHeading } from "./ui/Section";

const featureIcons = {
  route: BookOpenCheck,
  message: MessageCircle,
  lightbulb: Lightbulb,
  shield: ShieldCheck,
  devices: MonitorSmartphone,
  bookmark: BookmarkCheck,
};

export function Features() {
  const { features } = landingContent;
  return (
    <section className="section-shell section-block" aria-labelledby="features-title">
      <SectionHeading id="features-title" eyebrow={features.eyebrow} title={features.title} />
      <div className="feature-grid">
        {features.items.map((feature) => {
          const Icon = featureIcons[feature.icon];
          return (
            <Reveal className="feature-card" key={feature.title}>
              <span className="feature-icon">
                <Icon size={23} aria-hidden="true" />
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
