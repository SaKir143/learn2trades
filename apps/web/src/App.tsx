import { BrowserRouter, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import { Footer } from "./components/Footer";
import { ApiHealth } from "./components/ApiHealth";
import { Navbar } from "./components/Navbar";
import { RESERVED_REFERRAL_CODES } from "./content/landing";
import { LandingPage } from "./site-pages/Landing";
import { LoginPage, NotFoundPage, SignupPage } from "./site-pages/AccountPages";

function ReferralRoute() {
  const { code = "" } = useParams();
  const validCode = /^[a-z0-9]{7}$/.test(code) && !RESERVED_REFERRAL_CODES.has(code);
  return validCode ? <SignupPage referralCode={code} /> : <NotFoundPage />;
}

function SignupRoute() {
  const [searchParams] = useSearchParams();
  return <SignupPage plan={searchParams.get("plan") ?? undefined} />;
}

function AppLayout() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupRoute />} />
        <Route path="/:code" element={<ReferralRoute />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Footer />
      <ApiHealth />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
