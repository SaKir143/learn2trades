import { ArrowRight, Check, Link2, UserRoundPlus, WalletCards } from "lucide-react";
import { landingContent, SHOW_BONUS_AMOUNTS } from "../content/landing";
import { Reveal } from "./ui/Section";

const flowIcons = [UserRoundPlus, Link2, WalletCards];

export function Affiliate() {
  const { affiliate } = landingContent;
  return (
    <section
      id="affiliate"
      className="section-shell section-block"
      aria-labelledby="affiliate-title"
    >
      <Reveal className="affiliate-panel">
        <div className="affiliate-copy">
          <p className="eyebrow">{affiliate.eyebrow}</p>
          <h2 id="affiliate-title">{affiliate.title}</h2>
          <p className="affiliate-description">{affiliate.description}</p>
          <ol className="affiliate-flow">
            {affiliate.flow.map((step, index) => {
              const Icon = flowIcons[index];
              return (
                <li key={step}>
                  <span>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <p>{step}</p>
                </li>
              );
            })}
          </ol>
          <div className="eligibility-note">
            <h3>{affiliate.eligibilityTitle}</h3>
            <p>{affiliate.eligibility}</p>
          </div>
        </div>
        <div className="affiliate-details">
          <div className="bonus-card">
            <h3>{affiliate.referralTitle}</h3>
            <ul className="bonus-list">
              {affiliate.bonuses.map((amount, index) => (
                <li key={affiliate.bonusNames[index]}>
                  <span>{affiliate.bonusNames[index]}</span>
                  {SHOW_BONUS_AMOUNTS && (
                    <strong>
                      {landingContent.packages.currencyPrefix} {amount.toLocaleString("en-IN")}
                    </strong>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="team-card">
            <div className="team-card__heading">
              <h3>{affiliate.teamTitle}</h3>
              <span>{affiliate.teamNote}</span>
            </div>
            <ul className="team-list">
              {affiliate.teamBonuses.map((team) => (
                <li key={team.tier}>
                  <span>
                    <Check size={15} aria-hidden="true" />
                    {team.tier}
                  </span>
                  <span>
                    {team.unlocks}
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="affiliate-disclaimer">{affiliate.disclaimer}</p>
        </div>
      </Reveal>
    </section>
  );
}
