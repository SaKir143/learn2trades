import { Link } from "react-router-dom";
import { landingContent } from "../content/landing";

function PageShell({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return (
    <main className="account-page section-shell">
      <div className="account-card">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{detail}</p>
        <Link className="button button--primary" to="/">
          {landingContent.accountHomeLabel}
        </Link>
      </div>
    </main>
  );
}

export function LoginPage() {
  return (
    <PageShell
      eyebrow={landingContent.loginLabel}
      title={landingContent.accountPages.loginTitle}
      detail={landingContent.accountPages.loginDescription}
    />
  );
}

export function SignupPage({ referralCode, plan }: { referralCode?: string; plan?: string }) {
  const packageName = landingContent.packages.items.find((item) => item.slug === plan)?.name;
  const detail = referralCode
    ? `${landingContent.accountPages.referredBy} ${referralCode}`
    : packageName
      ? `${landingContent.accountPages.selectedPackage} ${packageName}`
      : landingContent.accountPages.signupDescription;
  return (
    <PageShell
      eyebrow={landingContent.signupLabel}
      title={landingContent.accountPages.signupTitle}
      detail={detail}
    />
  );
}

export function NotFoundPage() {
  return (
    <PageShell
      eyebrow={landingContent.accountPages.notFoundEyebrow}
      title={landingContent.accountPages.notFoundTitle}
      detail={landingContent.accountPages.notFoundDescription}
    />
  );
}
