import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { landingContent } from "../content/landing";
import { Reveal, SectionHeading } from "./ui/Section";

export function Faq() {
  const { faq } = landingContent;
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" className="section-shell section-block" aria-labelledby="faq-title">
      <SectionHeading id="faq-title" eyebrow={faq.eyebrow} title={faq.title} centered />
      <Reveal className="faq-list">
        {faq.items.map((item, index) => {
          const isOpen = openIndex === index;
          const answerId = `faq-answer-${index}`;
          return (
            <article className={`faq-item${isOpen ? " faq-item--open" : ""}`} key={item.question}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={answerId}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                >
                  <span>{item.question}</span>
                  <ChevronDown size={20} aria-hidden="true" />
                </button>
              </h3>
              <div className="faq-answer" id={answerId} aria-hidden={!isOpen}>
                <p>{item.answer}</p>
              </div>
            </article>
          );
        })}
      </Reveal>
    </section>
  );
}
