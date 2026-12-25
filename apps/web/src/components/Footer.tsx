import { BriefcaseBusiness, Camera, Play } from "lucide-react";
import { Link } from "react-router-dom";
import logo from "../assets/logo.svg";
import { landingContent } from "../content/landing";

const socialIcons = {
  Instagram: Camera,
  YouTube: Play,
  LinkedIn: BriefcaseBusiness,
};
const copyrightYear = new Date().getFullYear();

export function Footer() {
  const { footer } = landingContent;
  return (
    <footer className="site-footer">
      <div className="section-shell">
        <div className="footer-main">
          <div className="footer-brand">
            <Link className="brand" to="/" aria-label={`${landingContent.brand} home`}>
              <img src={logo} width="42" height="42" alt="" />
              <span>{landingContent.brand}</span>
            </Link>
            <p>{footer.description}</p>
            <div className="social-links">
              {footer.socialLabels.map((label) => {
                const Icon = socialIcons[label];
                return (
                  <a href="#" key={label} aria-label={label}>
                    <Icon size={18} aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </div>
          <nav className="footer-nav" aria-label="Footer navigation">
            <h2>{landingContent.footerLinksTitle}</h2>
            {landingContent.nav.map((item) => (
              <a href={item.href} key={item.href}>
                {item.label}
              </a>
            ))}
            <Link to="/login">{landingContent.loginLabel}</Link>
            <Link to="/signup">{landingContent.signupLabel}</Link>
          </nav>
          <nav className="footer-nav" aria-label="Legal">
            <h2>{landingContent.legalTitle}</h2>
            {footer.legalLinks.map((label) => (
              <a href="#" key={label}>
                {label}
              </a>
            ))}
          </nav>
        </div>
        <p className="footer-disclaimer">{footer.disclaimer}</p>
        <div className="footer-bottom">
          <p>
            © {copyrightYear} {landingContent.brand}. {footer.copyright}
          </p>
          <a href={`https://${landingContent.website}`} target="_blank" rel="noreferrer">
            {landingContent.website}
          </a>
        </div>
      </div>
    </footer>
  );
}
