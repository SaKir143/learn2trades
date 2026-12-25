import { BookOpen, CircleCheck, MonitorPlay, ReceiptText } from "lucide-react";
import { landingContent } from "../content/landing";
import { Reveal } from "./ui/Section";

const icons = [BookOpen, MonitorPlay, CircleCheck, ReceiptText];

export function HighlightsStrip() {
  return (
    <section className="highlights section-shell" aria-label={landingContent.highlightsLabel}>
      {landingContent.highlights.map((item, index) => {
        const Icon = icons[index];
        return (
          <Reveal className="highlight-item" key={item}>
            <Icon size={20} aria-hidden="true" />
            <span>{item}</span>
          </Reveal>
        );
      })}
    </section>
  );
}
