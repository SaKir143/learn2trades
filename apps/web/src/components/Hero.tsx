import { ArrowDown, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { landingContent, LAUNCH_DATE } from "../content/landing";
import { ActionLink } from "./ui/button";
import { Countdown } from "./Countdown";
import { HeroVisual } from "./HeroVisual";

const launchLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
}).format(LAUNCH_DATE);

export function Hero() {
  const { hero } = landingContent;
  const starterPrice = landingContent.packages.items[0].price.toLocaleString("en-IN");
  return (
    <section className="hero section-shell" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="launch-pill">
          <span />
          {hero.badgePrefix} {launchLabel}
        </p>
        <p className="hero-tagline">{landingContent.tagline}</p>
        <h1 id="hero-title">{hero.title}</h1>
        <p className="hero-description">{hero.description}</p>
        <div className="hero-actions">
          <ActionLink to="/signup" className="button-arrow">
            {hero.primaryPrefix} {landingContent.packages.currencyPrefix} {starterPrice}
            <ArrowRight size={18} aria-hidden="true" />
          </ActionLink>
          <a className="button button--secondary" href="#packages">
            {hero.secondary}
            <ArrowDown size={17} aria-hidden="true" />
          </a>
        </div>
        <div className="countdown-wrap">
          <p>{hero.countdown.label}</p>
          <Countdown />
        </div>
        <Link to="/signup" className="hero-text-link">
          {hero.signupNote}
        </Link>
      </div>
      <HeroVisual />
    </section>
  );
}
