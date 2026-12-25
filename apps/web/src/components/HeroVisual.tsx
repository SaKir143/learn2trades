import { Play } from "lucide-react";
import { landingContent } from "../content/landing";

export function HeroVisual() {
  const { visuals } = landingContent.hero;
  return (
    <div className="hero-visual">
      <div className="chart-card">
        <div className="chart-card__top">
          <span>{visuals.chartLabel}</span>
          <span className="chart-live-dot" />
        </div>
        <svg
          className="market-chart"
          viewBox="0 0 460 220"
          role="img"
          aria-label={visuals.chartAriaLabel}
        >
          <defs>
            <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#7b48ff" stopOpacity=".35" />
              <stop offset="100%" stopColor="#7b48ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M10 180 72 154 126 165 186 112 239 128 298 78 352 96 432 30v180H10Z"
            fill="url(#chartFill)"
          />
          <path
            d="M10 180 72 154 126 165 186 112 239 128 298 78 352 96 432 30"
            fill="none"
            stroke="#a98aff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[
            { x: 45, y: 138, h: 36 },
            { x: 108, y: 130, h: 42 },
            { x: 170, y: 98, h: 50 },
            { x: 232, y: 88, h: 54 },
            { x: 294, y: 61, h: 49 },
            { x: 356, y: 48, h: 57 },
            { x: 414, y: 25, h: 45 },
          ].map((candle) => (
            <g key={candle.x} stroke="#48d6a0" strokeWidth="2">
              <path d={`M${candle.x} ${candle.y - 12}v${candle.h + 24}`} />
              <rect
                x={candle.x - 7}
                y={candle.y}
                width="14"
                height={candle.h}
                rx="2"
                fill="#48d6a0"
              />
            </g>
          ))}
          <path
            d="m406 31 27-4-7 25"
            fill="none"
            stroke="#48d6a0"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="chart-grid" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="book-stack">
        {visuals.covers.map((title, index) => (
          <div className={`book-cover book-cover--${index + 1}`} key={title}>
            <span className="book-cover__mark">{landingContent.logoMark}</span>
            <strong>{title}</strong>
            <small>{landingContent.brand}</small>
          </div>
        ))}
      </div>
      <div className="video-float">
        <span className="video-play">
          <Play size={16} fill="currentColor" aria-hidden="true" />
        </span>
        <span>
          <strong>{visuals.video}</strong>
          <small>{landingContent.hero.videoLabel}</small>
        </span>
      </div>
    </div>
  );
}
