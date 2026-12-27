import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Footer } from "./components/Footer";
import { ApiHealth } from "./components/ApiHealth";
import { Navbar } from "./components/Navbar";
import { LandingPage } from "./site-pages/Landing";
import { MatrixTreePage } from "./site-pages/MatrixTreePages";
import {
  AdminContentManagementPage,
  MemberLibraryPage,
  MemberPackagesPage,
} from "./site-pages/ContentPages";
import {
  AdminRefundsPage,
  AdminPaymentSettingsPage,
  AdminQrTopUpsPage,
  MemberWalletPage,
} from "./site-pages/WalletPages";
import {
  AdminPlaceholderPage,
  DashboardPlaceholderPage,
  LoginPage,
  NotFoundPage,
  SignupPage,
} from "./site-pages/AccountPages";

function ReferralRoute() {
  const { code = "" } = useParams();
  const validCode = /^(?=.*\d)[a-z0-9]{7}$/.test(code);
  return validCode ? <SignupPage referralCode={code} /> : <NotFoundPage />;
}

function SignupRoute() {
  const [searchParams] = useSearchParams();
  return <SignupPage plan={searchParams.get("plan") ?? undefined} />;
}

function AppLayout() {
  const { pathname } = useLocation();
  const isMatrixTreePage = ["/admin/matrix-tree", "/dashboard/matrix-tree"].includes(
    pathname.replace(/\/+$/, ""),
  );

  return (
    <>
      {!isMatrixTreePage ? <Navbar /> : null}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupRoute />} />
        <Route path="/dashboard" element={<DashboardPlaceholderPage />} />
        <Route path="/dashboard/packages" element={<MemberPackagesPage />} />
        <Route path="/dashboard/library" element={<MemberLibraryPage />} />
        <Route path="/dashboard/wallet" element={<MemberWalletPage />} />
        <Route path="/dashboard/matrix-tree" element={<MatrixTreePage adminOnly={false} />} />
        <Route path="/admin" element={<AdminPlaceholderPage />} />
        <Route path="/admin/content" element={<AdminContentManagementPage />} />
        <Route path="/admin/payment-settings" element={<AdminPaymentSettingsPage />} />
        <Route path="/admin/wallets" element={<AdminQrTopUpsPage />} />
        <Route path="/admin/refunds" element={<AdminRefundsPage />} />
        <Route path="/admin/matrix-tree" element={<MatrixTreePage adminOnly />} />
        <Route path="/:code" element={<ReferralRoute />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      {!isMatrixTreePage ? <Footer /> : null}
      {!isMatrixTreePage ? <ApiHealth /> : null}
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
