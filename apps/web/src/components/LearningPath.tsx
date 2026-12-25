import { ArrowDown, ArrowRight } from "lucide-react";
import { landingContent } from "../content/landing";
import { Reveal, SectionHeading } from "./ui/Section";

export function LearningPath() {
  const { learningPath, packages } = landingContent;
  return (
    <section
      id="learning-path"
      className="section-shell section-block"
      aria-labelledby="path-title"
    >
      <SectionHeading
        id="path-title"
        eyebrow={learningPath.eyebrow}
        title={learningPath.title}
        description={learningPath.note}
        centered
      />
      <div className="path-track">
        {packages.items.map((item, index) => (
          <Reveal className={`path-step path-step--${index + 1}`} key={item.slug}>
            <span className="path-number">{String(index + 1).padStart(2, "0")}</span>
            <p className="path-step__overline">{item.shortContent}</p>
            <h3>{item.name}</h3>
            <p className="path-price">
              {packages.currencyPrefix} {item.price.toLocaleString("en-IN")}{" "}
              <small>{packages.taxLabel}</small>
            </p>
            {index < packages.items.length - 1 && (
              <span className="path-connector" aria-hidden="true">
                <ArrowRight />
              </span>
            )}
            {index < packages.items.length - 1 && (
              <span className="path-connector-mobile" aria-hidden="true">
                <ArrowDown />
              </span>
            )}
          </Reveal>
        ))}
      </div>
    </section>
  );
}
