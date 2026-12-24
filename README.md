# Learn 2 Trades landing page

Responsive, static React landing page for Learn 2 Trades. The frontend is built with React 19, Vite, TypeScript, Tailwind CSS 3.4, React Router, and Lucide icons. It makes no backend calls and does not use localStorage.

## Run locally

```powershell
cd frontend
npm install
npm run dev
```

Create a production build with `npm run build`; Vite writes the static site to `frontend/dist`.

## Edit landing-page content

Update the copy, package prices, FAQs, launch date, and affiliate information in `frontend/src/content/landing.ts`. The launch date is the `LAUNCH_DATE` constant. Set `SHOW_BONUS_AMOUNTS` to `false` to hide referral bonus figures. Team-bonus amounts are intentionally not shown until confirmed. `ALLOW_LIFETIME_CLAIM` is `false`; keep it false unless a lifetime-access claim is approved.

## Replace the logo

Replace `frontend/src/assets/logo.svg` to change the logo in the navbar and footer. Keep its file name and dimensions, or update the import in those components. Replace `frontend/public/logo.svg` too if you want the browser favicon to match.

## Deploy to Hostinger

Build the frontend and upload the **contents** of `frontend/dist` to `public_html`. The `frontend/public/.htaccess` SPA rewrite is copied into `dist` automatically; keep it in `public_html` so referral links such as `https://www.learn2trades.com/abc1234` load the React app and are handled by React Router.

The login, signup, and referral destinations are presentation placeholders. The account flow, affiliate terms/payouts, and team-bonus amounts still need to be connected or confirmed.

## Standalone HTML copy

`html/new.html` is a separate, framework-free copy of the landing page. Its stylesheet, theme tokens, logo, Roboto fonts, and interaction script are under `html/assets/`. It can be opened directly or served as a static file. Its content is duplicated rather than generated from the React app, so update both versions when changing landing-page copy or prices.
