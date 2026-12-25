export const LAUNCH_DATE = new Date("2027-01-01T00:00:00+05:30");
export const SHOW_BONUS_AMOUNTS = true;
export const ALLOW_LIFETIME_CLAIM = false;

export const landingContent = {
  brand: "Learn 2 Trades",
  logoMark: "L2T",
  tagline: "Learn · Trade · Grow",
  website: "www.learn2trades.com",
  loginLabel: "Login",
  signupLabel: "Sign Up",
  navLabels: { open: "Open navigation", close: "Close navigation" },
  nav: [
    { label: "Courses", href: "#packages" },
    { label: "Learning Path", href: "#learning-path" },
    { label: "Affiliate", href: "#affiliate" },
    { label: "FAQ", href: "#faq" },
  ],
  hero: {
    badgePrefix: "Launching",
    signupNote: "Education designed to grow with you",
    title: "Learn the Market. Trade with Confidence.",
    description:
      "Learn at your own pace with structured eBooks and pre-recorded video classes designed to make trading easier to understand.",
    primaryPrefix: "Get Started from",
    secondary: "See the Packages",
    videoLabel: "A quick preview",
    countdown: {
      label: "We launch in",
      ariaLabel: "Time remaining until launch",
      live: "We're live",
      days: "Days",
      hours: "Hours",
      minutes: "Minutes",
      seconds: "Seconds",
    },
    visuals: {
      covers: ["Trading Basics", "Risk Management", "Technical Analysis"],
      video: "Your next lesson",
      chartLabel: "A clearer view of the market",
      chartAriaLabel: "Candlesticks with an upward trend and arrow",
    },
  },
  highlights: [
    "Downloadable eBooks",
    "Pre-recorded video classes",
    "Learn at your own pace",
    "Prices include GST",
  ],
  highlightsLabel: "Learning highlights",
  features: {
    eyebrow: "A clearer way to learn",
    title: "Everything you need to start trading smarter",
    items: [
      {
        icon: "route",
        title: "A structured learning path",
        body: "Build your understanding one step at a time.",
      },
      {
        icon: "message",
        title: "Simple, jargon-free language",
        body: "Learn key ideas without getting lost in jargon.",
      },
      {
        icon: "lightbulb",
        title: "Practical examples",
        body: "Connect concepts to practical market examples.",
      },
      {
        icon: "shield",
        title: "Risk-management focus",
        body: "Make risk awareness part of your learning from day one.",
      },
      {
        icon: "devices",
        title: "Learn on any device",
        body: "Study on a phone, tablet, or computer at your pace.",
      },
      {
        icon: "bookmark",
        title: "Your content, ready when you are",
        body: ALLOW_LIFETIME_CLAIM
          ? "Lifetime access to your purchased content."
          : "Get access to your purchased content when you need it.",
      },
    ],
  },
  learningPath: {
    eyebrow: "Your learning path",
    title: "Step by step. No gaps in your learning.",
    note: "Packages must be purchased in order. Each step builds on the one before it, so there are no gaps in your learning.",
  },
  packages: {
    eyebrow: "Choose your next step",
    title: "Learning packages",
    currencyPrefix: "Rs.",
    taxLabel: "Incl. GST",
    ebookLabel: "eBooks",
    videoLabel: "Videos + eBooks",
    chooseLabel: "Choose",
    popularLabel: "Most Popular",
    items: [
      {
        slug: "starter",
        name: "Starter",
        price: 599,
        shortContent: "3 downloadable eBooks",
        contentType: "eBooks",
        includes: ["3 downloadable eBooks", "Start with the fundamentals"],
      },
      {
        slug: "intern",
        name: "Intern",
        price: 1199,
        shortContent: "6 downloadable eBooks",
        contentType: "eBooks",
        includes: ["6 downloadable eBooks", "Build on your foundation"],
      },
      {
        slug: "explorer",
        name: "Explorer",
        price: 2499,
        shortContent: "Video classes + 3 eBooks",
        contentType: "Videos + eBooks",
        includes: ["Pre-recorded video classes", "3 downloadable eBooks"],
        popular: true,
      },
      {
        slug: "mastery",
        name: "Mastery",
        price: 5999,
        shortContent: "Video classes + 6 eBooks",
        contentType: "Videos + eBooks",
        includes: ["Pre-recorded video classes", "6 downloadable eBooks"],
      },
    ],
  },
  howItWorks: {
    eyebrow: "Getting started",
    title: "How it works",
    steps: [
      { title: "Sign up", body: "Create your account to begin your learning journey." },
      {
        title: "Buy Starter and start learning",
        body: "Get your first eBooks and begin with the basics.",
      },
      { title: "Upgrade step by step", body: "Move through each package as you are ready." },
    ],
  },
  affiliate: {
    eyebrow: "Share what you learn",
    title: "Learn. Refer. Earn.",
    description:
      "Invite others to learn with you and earn referral bonuses when they purchase packages.",
    flow: [
      "Join by purchasing Starter",
      "Share your personal referral link",
      "Earn eligible referral bonuses",
    ],
    referralTitle: "Referral bonuses",
    teamTitle: "Team bonuses",
    eligibilityTitle: "How eligibility works",
    eligibility:
      "Buy Starter to become an active member and receive a personal referral link. The Starter Bonus applies to every package your referral buys. Intern, Explorer, and Mastery bonuses apply only when you already own that package.",
    bonusNames: ["Starter Bonus", "Intern Bonus", "Explorer Bonus", "Mastery Bonus"],
    bonuses: [250, 250, 750, 2250],
    teamBonuses: [
      { tier: "Tier 1", unlocks: "Starter" },
      { tier: "Tier 2", unlocks: "Intern" },
      { tier: "Tier 3", unlocks: "Explorer" },
      { tier: "Tier 4", unlocks: "Mastery" },
    ],
    teamNote: "Team bonus amounts are not final and are not displayed.",
    disclaimer:
      "Earnings depend on actual course purchases through your referral and are not guaranteed. Terms and payout conditions apply.",
  },
  faq: {
    eyebrow: "Good questions",
    title: "Frequently asked questions",
    items: [
      {
        question: "What is Learn 2 Trades?",
        answer:
          "Learn 2 Trades is an online trading-education brand offering downloadable eBooks and pre-recorded video classes.",
      },
      {
        question: "Who is it for?",
        answer:
          "The learning materials are for people who want to build their understanding of trading at their own pace.",
      },
      {
        question: "What do I get in each package?",
        answer:
          "Starter includes 3 eBooks, Intern includes 6 eBooks, Explorer includes video classes and 3 eBooks, and Mastery includes video classes and 6 eBooks.",
      },
      {
        question: "Why do I have to buy packages in order?",
        answer:
          "The learning path is designed to build knowledge step by step, with each package following the previous one.",
      },
      {
        question: "Are prices inclusive of GST?",
        answer: "Yes. All listed package prices include GST.",
      },
      {
        question: "How does the affiliate program work?",
        answer:
          "After purchasing Starter, active members receive a referral link and may earn eligible bonuses from actual package purchases. Terms and payout conditions apply.",
      },
      {
        question: "Is this investment advice?",
        answer:
          "No. Learn 2 Trades provides educational content only and does not provide investment advice or guarantee returns.",
      },
    ],
  },
  finalCta: {
    title: "Your Trading Journey Starts Today",
    button: "Join Now",
  },
  footer: {
    description: "Learn trading concepts with clear, structured learning at your own pace.",
    disclaimer:
      "Educational content only. Trading in financial markets involves risk. Learn 2 Trades does not provide investment advice or guaranteed returns.",
    legalLinks: ["Privacy Policy", "Terms", "Refund Policy", "Contact"],
    socialLabels: ["Instagram", "YouTube", "LinkedIn"],
    copyright: "All rights reserved.",
  },
  footerLinksTitle: "Explore",
  legalTitle: "Information",
  accountHomeLabel: "Back to home",
  accountPages: {
    loginTitle: "Welcome back",
    loginDescription: "The sign-in experience will be connected when the account system is ready.",
    signupTitle: "Start learning with us",
    signupDescription: "Account creation will be available when registration is connected.",
    selectedPackage: "Selected package:",
    referredBy: "Referred by code:",
    notFoundEyebrow: "404",
    notFoundTitle: "This page isn't here",
    notFoundDescription: "The link may be incorrect or the page may have moved.",
  },
} as const;

export const RESERVED_REFERRAL_CODES = new Set([
  "privacy",
  "contact",
  "support",
  "refunds",
  "terms",
  "login",
  "signup",
]);

// TODO: Confirm team bonus amounts and terms before displaying any figures.
