import { landingContent, LAUNCH_DATE } from "../content/landing";
import { useCountdown } from "../hooks/useCountdown";

const units = [
  { key: "days", label: landingContent.hero.countdown.days },
  { key: "hours", label: landingContent.hero.countdown.hours },
  { key: "minutes", label: landingContent.hero.countdown.minutes },
  { key: "seconds", label: landingContent.hero.countdown.seconds },
] as const;

export function Countdown() {
  const countdown = useCountdown(LAUNCH_DATE);
  if (countdown.isLive) return <p className="live-message">{landingContent.hero.countdown.live}</p>;

  return (
    <div className="countdown" role="timer" aria-label={landingContent.hero.countdown.ariaLabel}>
      {units.map(({ key, label }) => (
        <div className="countdown-tile" key={key}>
          <span aria-live={key === "seconds" ? "polite" : undefined}>
            {String(countdown[key]).padStart(2, "0")}
          </span>
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}
