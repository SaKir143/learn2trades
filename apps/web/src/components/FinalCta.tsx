import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { landingContent } from "../content/landing";
import { ActionLink } from "./ui/button";
import { Reveal } from "./ui/Section";

export function FinalCta() {
  const { finalCta } = landingContent;
  return (
    <section className="section-shell section-block" aria-labelledby="final-cta-title">
      <Reveal className="final-cta">
        <div>
          <p className="eyebrow">{landingContent.tagline}</p>
          <h2 id="final-cta-title">{finalCta.title}</h2>
        </div>
        <div className="final-cta__action">
          <ActionLink to="/signup" className="button-arrow">
            {finalCta.button}
            <ArrowRight size={18} aria-hidden="true" />
          </ActionLink>
          <Link to="/" className="final-cta__url">
            {landingContent.website}
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
