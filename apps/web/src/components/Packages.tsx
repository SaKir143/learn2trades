import { Check } from "lucide-react";
import { landingContent } from "../content/landing";
import { ActionLink } from "./ui/button";
import { Reveal, SectionHeading } from "./ui/Section";

export function Packages() {
  const { packages } = landingContent;
  return (
    <section id="packages" className="section-shell section-block" aria-labelledby="packages-title">
      <SectionHeading
        id="packages-title"
        eyebrow={packages.eyebrow}
        title={packages.title}
        centered
      />
      <div className="package-grid">
        {packages.items.map((item) => (
          <Reveal
            className={`package-card${"popular" in item && item.popular ? " package-card--featured" : ""}`}
            key={item.slug}
          >
            {"popular" in item && item.popular && (
              <span className="popular-pill">{packages.popularLabel}</span>
            )}
            <p className="package-type">{item.contentType}</p>
            <h3>{item.name}</h3>
            <p className="package-price">
              {packages.currencyPrefix} {item.price.toLocaleString("en-IN")}
            </p>
            <p className="tax-note">{packages.taxLabel}</p>
            <ul className="check-list">
              {item.includes.map((included) => (
                <li key={included}>
                  <Check size={17} aria-hidden="true" />
                  <span>{included}</span>
                </li>
              ))}
            </ul>
            <ActionLink
              to={`/signup?plan=${item.slug}`}
              variant={"popular" in item && item.popular ? "primary" : "secondary"}
              className="package-button"
            >
              {packages.chooseLabel} {item.name}
            </ActionLink>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
