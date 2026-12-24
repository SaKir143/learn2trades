const launchDate = new Date("2027-01-01T00:00:00+05:30");
const launchDateLabel = document.querySelector("[data-launch-date]");
const countdown = document.querySelector("[data-countdown]");
const countdownWrap = document.querySelector(".countdown-wrap");
const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#primary-navigation");
const header = document.querySelector(".site-header");

if (launchDateLabel instanceof HTMLElement) {
  launchDateLabel.textContent = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(launchDate);
}

function updateCountdown() {
  if (!(countdown instanceof HTMLElement) || !(countdownWrap instanceof HTMLElement)) return;
  const remaining = Math.max(0, launchDate.getTime() - Date.now());
  if (remaining === 0) {
    countdownWrap.innerHTML = "<p class=\"live-message\">We're live</p>";
    window.clearInterval(countdownTimer);
    return;
  }

  const totalSeconds = Math.floor(remaining / 1000);
  const values = {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
  };
  for (const [unit, value] of Object.entries(values)) {
    const node = countdown.querySelector(`[data-${unit}]`);
    if (node) node.textContent = String(value).padStart(2, "0");
  }
}

const countdownTimer = window.setInterval(updateCountdown, 1000);
updateCountdown();

function closeNavigation() {
  if (!(menuButton instanceof HTMLButtonElement) || !(navigation instanceof HTMLElement)) return;
  navigation.classList.remove("main-nav--open");
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Open navigation");
  const path = menuButton.querySelector("path");
  path?.setAttribute("d", "M4 6h16M4 12h16M4 18h16");
}

menuButton?.addEventListener("click", () => {
  if (!(menuButton instanceof HTMLButtonElement) || !(navigation instanceof HTMLElement)) return;
  const expanded = menuButton.getAttribute("aria-expanded") !== "true";
  navigation.classList.toggle("main-nav--open", expanded);
  menuButton.setAttribute("aria-expanded", String(expanded));
  menuButton.setAttribute("aria-label", expanded ? "Close navigation" : "Open navigation");
  const path = menuButton.querySelector("path");
  path?.setAttribute("d", expanded ? "M6 6l12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16");
});

navigation?.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeNavigation));

function updateHeader() {
  header?.classList.toggle("site-header--scrolled", window.scrollY > 12);
}

window.addEventListener("scroll", updateHeader, { passive: true });
updateHeader();

document.querySelectorAll(".faq-item button").forEach((button) => {
  button.addEventListener("click", () => {
    const item = button.closest(".faq-item");
    const answerId = button.getAttribute("aria-controls");
    const answer = answerId ? document.getElementById(answerId) : null;
    const shouldOpen = button.getAttribute("aria-expanded") !== "true";

    document.querySelectorAll(".faq-item").forEach((otherItem) => {
      otherItem.classList.remove("faq-item--open");
      otherItem.querySelector("button")?.setAttribute("aria-expanded", "false");
      const otherAnswerId = otherItem.querySelector("button")?.getAttribute("aria-controls");
      if (otherAnswerId) document.getElementById(otherAnswerId)?.setAttribute("aria-hidden", "true");
    });

    if (shouldOpen && item) {
      item.classList.add("faq-item--open");
      button.setAttribute("aria-expanded", "true");
      answer?.setAttribute("aria-hidden", "false");
    }
  });
});

document.querySelectorAll("[data-current-year]").forEach((node) => {
  node.textContent = String(new Date().getFullYear());
});

const revealElements = document.querySelectorAll(".reveal");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reducedMotion || !("IntersectionObserver" in window)) {
  revealElements.forEach((element) => element.classList.add("is-visible"));
} else {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealElements.forEach((element) => revealObserver.observe(element));
}
