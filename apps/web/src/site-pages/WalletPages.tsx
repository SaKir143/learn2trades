import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiBase, fetchCsrf, fetchSession } from "./AccountPages";

type WalletSummary = {
  wallets: { main: { balancePaise: number }; withdraw: { balancePaise: number } };
  pendingBonusPaise: number;
  availableBonusPaise: number;
  bonusEntries: {
    id: string;
    type: string;
    amountPaise: number;
    status: "PENDING" | "AVAILABLE" | "WASHED_OUT" | "CANCELLED";
    availableAt: string | null;
    createdAt: string;
    package: { level: number; name: string };
  }[];
  recentEntries: {
    id: string;
    wallet: "MAIN" | "WITHDRAW";
    direction: "CREDIT" | "DEBIT";
    amountPaise: number;
    type: string;
    createdAt: string;
  }[];
  topUps: {
    id: string;
    amountPaise: number;
    utr: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    rejectionReason: string | null;
    createdAt: string;
  }[];
};

type ActivationTarget = {
  userId: string;
  fullName: string;
  nextPackage: {
    level: number;
    name: string;
    pricePaise: number;
    refundFeePaise: number;
    gstRate: number;
  };
};

type AdminTopUp = {
  id: string;
  amountPaise: number;
  utr: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewReason: string | null;
  rejectionReason: string | null;
  createdAt: string;
  user: { userId: string; fullName: string };
  screenshotUrl: string;
};

type CompanyPaymentQr = {
  id: number;
  payeeName: string;
  upiId: string;
  contentType: string;
  imageUrl: string;
  downloadName: string;
};

type CompanyPaymentQrRevision = CompanyPaymentQr & {
  createdAt: string;
  changedBy: { name: string; loginId: string };
};

type MemberRefundSummary = {
  eligibleOrder: {
    id: string;
    packagePricePaise: number;
    feePaise: number;
    amountPaise: number;
    activatedAt: string;
    refundEligibleUntil: string;
    requestAvailableAt: string | null;
    canRequest: boolean;
    declineCount: number;
    package: { level: number; name: string };
  } | null;
  openRefund: {
    id: string;
    amountPaise: number;
    feePaise: number;
    createdAt: string;
    order: { package: { name: string; level: number } };
  } | null;
  refunds: {
    id: string;
    amountPaise: number;
    feePaise: number;
    status: string;
    declineReason: string | null;
    declinedAt: string | null;
    resolvedAt: string | null;
    createdAt: string;
    payerNotifiedAt: string | null;
    order: {
      package: { name: string; level: number };
      payer: { userId: string; fullName: string } | null;
    };
    creditNote: {
      creditNoteNo: string;
      recipientName: string;
      invoiceNo: string | null;
      amountPaise: number;
      feePaise: number;
      gstRate: string;
      issuedAt: string;
    } | null;
  }[];
};

type AdminRefund = {
  id: string;
  amountPaise: number;
  feePaise: number;
  status: string;
  declineReason: string | null;
  declinedAt: string | null;
  resolvedAt: string | null;
  declineCount: number;
  createdAt: string;
  payerNotifiedAt: string | null;
  payerNotificationStatus: string;
  order: {
    id: string;
    refundEligibleUntil: string | null;
    package: { name: string; level: number };
    user: { userId: string; fullName: string };
    payer: { userId: string; fullName: string } | null;
  };
  creditNote: {
    creditNoteNo: string;
    recipientName: string;
    invoiceNo: string | null;
    amountPaise: number;
    gstRate: string;
    issuedAt: string;
  } | null;
};

async function responseError(response: Response) {
  const result: unknown = await response.json();
  if (
    typeof result === "object" &&
    result !== null &&
    "error" in result &&
    typeof result.error === "object" &&
    result.error !== null &&
    "message" in result.error &&
    typeof result.error.message === "string"
  ) {
    return result.error.message;
  }
  return "The request could not be completed.";
}

function ProtectedImage({
  imageUrl,
  alt,
  className = "company-qr-preview",
}: {
  imageUrl: string;
  alt: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = "";
    setFailed(false);
    void fetch(`${apiBase()}${imageUrl}`, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        return response.blob();
      })
      .then((image) => {
        createdUrl = URL.createObjectURL(image);
        if (active) setObjectUrl(createdUrl);
        else URL.revokeObjectURL(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [imageUrl]);

  if (objectUrl) return <img className={className} src={objectUrl} alt={alt} />;
  if (failed) return <p role="alert">Could not load this protected image.</p>;
  return <p role="status">Loading image preview…</p>;
}

function paiseFromRupees(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole = "0", fraction = ""] = value.trim().split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

function formatPaise(amount: number) {
  return `Rs. ${(amount / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatWalletBalance(amountPaise: number) {
  return `₹ ${(amountPaise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function WalletBalanceCard({
  name,
  balancePaise,
  detailsHref,
  actions,
}: {
  name: string;
  balancePaise: number;
  detailsHref: string;
  actions: string[];
}) {
  return (
    <article className="member-wallet-balance-card">
      <span className="member-wallet-glow member-wallet-glow--top" aria-hidden="true" />
      <span className="member-wallet-glow member-wallet-glow--bottom" aria-hidden="true" />
      <div className="member-wallet-balance-card__content">
        <span className="member-wallet-badge">
          <span aria-hidden="true" />
          {name}
        </span>
        <h2>{formatWalletBalance(balancePaise)}</h2>
        <div className="member-wallet-balance-details">
          <h3>Available Balance</h3>
          <a href={detailsHref}>View Details</a>
        </div>
        <hr />
        <h3 className="member-wallet-actions-title">What you can do</h3>
        <ul className="member-wallet-actions-list">
          {actions.map((action) => <li key={action}>• {action}</li>)}
        </ul>
      </div>
    </article>
  );
}

async function sendWalletRequest(path: string, options: RequestInit = {}) {
  const csrfToken = await fetchCsrf();
  const response = await fetch(`${apiBase()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...options.headers,
      "X-CSRF-Token": csrfToken,
    },
  });
  if (!response.ok) throw new Error(await responseError(response));
  return response;
}

function idempotencyKey() {
  return globalThis.crypto.randomUUID();
}

export function MemberWalletPage() {
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [refundSummary, setRefundSummary] = useState<MemberRefundSummary | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [amount, setAmount] = useState("");
  const [utr, setUtr] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [companyQr, setCompanyQr] = useState<(CompanyPaymentQr & { objectUrl: string }) | null>(
    null,
  );
  const [transferAmount, setTransferAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [targetUserId, setTargetUserId] = useState("");
  const [target, setTarget] = useState<ActivationTarget | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showRefundConfirmation, setShowRefundConfirmation] = useState(false);
  const navigate = useNavigate();
  const operationKeys = useRef(new Map<string, { fingerprint: string; key: string }>());
  const companyQrObjectUrl = useRef<string | null>(null);

  function getOperationKey(operation: string, fingerprint: string) {
    const previous = operationKeys.current.get(operation);
    if (previous?.fingerprint === fingerprint) return previous.key;
    const key = idempotencyKey();
    operationKeys.current.set(operation, { fingerprint, key });
    return key;
  }

  function clearOperationKey(operation: string) {
    operationKeys.current.delete(operation);
  }

  async function loadSummary() {
    const response = await fetch(`${apiBase()}/wallets`, { credentials: "include" });
    if (!response.ok) throw new Error(await responseError(response));
    setSummary((await response.json()) as WalletSummary);
  }

  async function loadRefundSummary() {
    const response = await fetch(`${apiBase()}/refunds`, { credentials: "include" });
    if (!response.ok) throw new Error(await responseError(response));
    setRefundSummary((await response.json()) as MemberRefundSummary);
  }

  async function loadCompanyQr() {
    const response = await fetch(`${apiBase()}/wallets/company-qr`, { credentials: "include" });
    if (!response.ok) throw new Error(await responseError(response));
    const qr = (await response.json()) as CompanyPaymentQr | null;
    if (!qr) {
      if (companyQrObjectUrl.current) URL.revokeObjectURL(companyQrObjectUrl.current);
      companyQrObjectUrl.current = null;
      setCompanyQr(null);
      return;
    }
    const imageResponse = await fetch(`${apiBase()}${qr.imageUrl}`, { credentials: "include" });
    if (!imageResponse.ok) throw new Error(await responseError(imageResponse));
    const objectUrl = URL.createObjectURL(await imageResponse.blob());
    if (companyQrObjectUrl.current) URL.revokeObjectURL(companyQrObjectUrl.current);
    companyQrObjectUrl.current = objectUrl;
    setCompanyQr({ ...qr, objectUrl });
  }

  useEffect(() => {
    let active = true;
    void fetchSession()
      .then(async (session) => {
        if (!active) return;
        if (!session) {
          navigate("/login", { replace: true });
          return;
        }
        if (session.role !== "member") {
          navigate("/admin", { replace: true });
          return;
        }
        setSessionId(session.loginId);
        setTargetUserId(session.loginId);
        await Promise.all([loadSummary(), loadCompanyQr(), loadRefundSummary()]);
      })
      .catch((requestError: unknown) => {
        if (active)
          setError(requestError instanceof Error ? requestError.message : "Unable to load wallet");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (companyQrObjectUrl.current) URL.revokeObjectURL(companyQrObjectUrl.current);
    };
  }, [navigate]);

  async function perform(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(successMessage);
      await loadSummary();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The request failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitTopUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountPaise = paiseFromRupees(amount);
    if (!companyQr) {
      setError("Payments are temporarily unavailable.");
      return;
    }
    if (!/^\d{12}$/.test(utr)) {
      setError("UTR must contain exactly 12 digits.");
      return;
    }
    if (!amountPaise || !screenshot) {
      setError("Enter a valid amount and attach your payment screenshot.");
      return;
    }
    await perform(async () => {
      const body = new FormData();
      body.set("amountPaise", String(amountPaise));
      body.set("utr", utr);
      body.set("screenshot", screenshot);
      await sendWalletRequest("/wallets/qr-top-ups", { method: "POST", body });
      setUtr("");
      setScreenshot(null);
    }, "Top-up submitted for admin verification. The Main wallet is credited after approval.");
  }

  async function transfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountPaise = paiseFromRupees(transferAmount);
    if (!amountPaise) return setError("Enter a valid transfer amount.");
    const key = getOperationKey("transfer", String(amountPaise));
    await perform(async () => {
      await sendWalletRequest("/wallets/transfers/withdraw-to-main", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ amountPaise }),
      });
      setTransferAmount("");
      clearOperationKey("transfer");
    }, "Funds transferred to your Main wallet.");
  }

  async function withdraw(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountPaise = paiseFromRupees(withdrawAmount);
    if (!amountPaise) return setError("Enter a valid withdrawal amount.");
    const key = getOperationKey("withdrawal", String(amountPaise));
    await perform(async () => {
      await sendWalletRequest("/wallets/withdrawal-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ amountPaise }),
      });
      setWithdrawAmount("");
      clearOperationKey("withdrawal");
    }, "Withdrawal request submitted. The requested funds are reserved.");
  }

  async function lookupTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setTarget(null);
    try {
      const response = await fetch(
        `${apiBase()}/wallets/activation-target/${encodeURIComponent(targetUserId.trim())}`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error(await responseError(response));
      setTarget((await response.json()) as ActivationTarget);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Member lookup failed");
    } finally {
      setBusy(false);
    }
  }

  async function activate() {
    if (!target) return;
    const key = getOperationKey("activation", `${target.userId}:${target.nextPackage.level}`);
    await perform(async () => {
      await sendWalletRequest("/wallets/activations", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ recipientUserId: target.userId }),
      });
      setTarget(null);
      setTargetUserId(sessionId);
      clearOperationKey("activation");
    }, "Package activated.");
  }

  async function requestRefund() {
    const order = refundSummary?.eligibleOrder;
    if (!order) return;
    const key = getOperationKey("refund", `${order.id}:${order.declineCount}`);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await sendWalletRequest(`/refunds/${encodeURIComponent(order.id)}`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
      });
      await response.json();
      setShowRefundConfirmation(false);
      clearOperationKey("refund");
      setMessage(
        "Refund request submitted. Your account stays active while it is pending; package access and upgrades are paused until the admin decides.",
      );
      await Promise.all([loadSummary(), loadRefundSummary()]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Refund request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="member-page member-wallet-page">
      <header className="member-page-header">
        <Link to="/dashboard" aria-label="Go back" className="member-back-button">
          <img src="/assets/icons/arrow-left.svg" alt="" />
        </Link>
        <h1>Wallet</h1>
        <span className="member-header-spacer" aria-hidden="true" />
      </header>
      {loading ? <p className="member-wallet-notice" role="status">Loading wallets…</p> : null}
        {error ? (
          <p className="member-wallet-notice member-wallet-notice--error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="member-wallet-notice" role="status">
            {message}
          </p>
        ) : null}
        {summary ? (
          <>
            <div className="member-wallet-balance-list">
              <WalletBalanceCard
                name="Main Wallet"
                balancePaise={summary.wallets.main.balancePaise}
                detailsHref="#main-wallet-details"
                actions={["Add Funds", "Self Upgrade", "Team Member Activation & Upgrade"]}
              />
              <WalletBalanceCard
                name="Withdraw Wallet"
                balancePaise={summary.wallets.withdraw.balancePaise}
                detailsHref="#withdraw-wallet-details"
                actions={["Request Withdrawal", "Transfer To Main Wallet"]}
              />
            </div>

            <section className="wallet-section" id="package-refunds">
              <h2>Package refunds</h2>
              {refundSummary?.openRefund?.order.package.level === 1 ? (
                <article className="member-package-card">
                  <p className="eyebrow">Admin review pending</p>
                  <h3>
                    {refundSummary.openRefund.order.package.name} ·{" "}
                    {formatPaise(refundSummary.openRefund.amountPaise)} after fee
                  </h3>
                  <p>
                    Your account remains active. This package's downloads and playback and any
                    upgrade are paused until the admin accepts or declines. Bonuses are held, and
                    only this Starter placement waits; other eligible placements continue.
                  </p>
                  <p>
                    If accepted, {formatPaise(refundSummary.openRefund.amountPaise)} will be
                    credited to your Withdraw wallet;{" "}
                    {formatPaise(refundSummary.openRefund.feePaise)} is the separately recorded fee.
                    This is not a cash or gateway refund.
                  </p>
                </article>
              ) : null}
              {refundSummary?.eligibleOrder ? (
                <article className="member-package-card">
                  <p className="eyebrow">
                    {refundSummary.eligibleOrder.package.name} · Level{" "}
                    {refundSummary.eligibleOrder.package.level}
                  </p>
                  <h3>{formatPaise(refundSummary.eligibleOrder.amountPaise)} to Withdraw</h3>
                  <p>
                    Package price: {formatPaise(refundSummary.eligibleOrder.packagePricePaise)} ·
                    Refund fee: {formatPaise(refundSummary.eligibleOrder.feePaise)}
                  </p>
                  <p>
                    Requests are available until{" "}
                    {new Date(refundSummary.eligibleOrder.refundEligibleUntil).toLocaleString(
                      "en-IN",
                      { timeZone: "Asia/Kolkata" },
                    )}
                    , before any eBook download or video start from this Starter package.
                  </p>
                  <p>
                    Only you, as the activated member, may request. The admin may accept or decline
                    with a reason. While pending, your account stays active, but package access,
                    upgrades, related bonuses, and this placement are held. Acceptance returns you
                    to inactive status, removes access, cancels related pending bonuses and credits
                    Rs. 500 to Withdraw; the payer is notified. A released sponsor bonus qualified
                    only through this package blocks the request, including funds already withdrawn,
                    reserved, or transferred. Pending bonuses are held while your request is open
                    and cancelled if accepted. Washed-out and cancelled bonuses do not block.
                  </p>
                  {refundSummary.eligibleOrder.declineCount >= 3 ? (
                    <p>
                      This activation has already had three declines. A fourth request can only be
                      accepted.
                    </p>
                  ) : null}
                  {!refundSummary.eligibleOrder.canRequest &&
                  refundSummary.eligibleOrder.requestAvailableAt ? (
                    <p>
                      You can request again after{" "}
                      {new Date(refundSummary.eligibleOrder.requestAvailableAt).toLocaleString(
                        "en-IN",
                        { timeZone: "Asia/Kolkata" },
                      )}
                      .
                    </p>
                  ) : null}
                  <button
                    className="button button--secondary"
                    disabled={busy || !refundSummary.eligibleOrder.canRequest}
                    onClick={() => setShowRefundConfirmation(true)}
                    type="button"
                  >
                    Request package refund
                  </button>
                </article>
              ) : (
                <p>No Starter package is currently eligible for a refund.</p>
              )}
              {showRefundConfirmation && refundSummary?.eligibleOrder ? (
                <article
                  aria-labelledby="refund-confirmation-title"
                  aria-modal="true"
                  className="member-package-card wallet-confirm"
                  role="alertdialog"
                >
                  <h3 id="refund-confirmation-title">Confirm package refund</h3>
                  <p>
                    This submits a request for admin review; it does not immediately refund you. If
                    accepted, {formatPaise(refundSummary.eligibleOrder.amountPaise)} will be
                    credited to your Withdraw wallet after the{" "}
                    {formatPaise(refundSummary.eligibleOrder.feePaise)} fee is deducted. It is not a
                    cash or gateway refund.
                  </p>
                  <p>
                    Your account remains active while pending. This package's access and upgrades
                    will be paused. The payer will be notified after the admin's decision.
                  </p>
                  <button
                    className="button button--primary"
                    disabled={busy}
                    onClick={() => void requestRefund()}
                    type="button"
                  >
                    {busy ? "Submitting…" : "Submit refund request"}
                  </button>
                  <button
                    className="button button--ghost"
                    disabled={busy}
                    onClick={() => setShowRefundConfirmation(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                </article>
              ) : null}
              <ul className="wallet-ledger">
                {(refundSummary?.refunds ?? []).map((refund) => (
                  <li key={refund.id}>
                    <span>
                      {refund.order.package.name} · {refund.status} ·{" "}
                      {new Date(refund.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                      {refund.creditNote && refund.order.package.level === 1
                        ? ` · Credit note ${refund.creditNote.creditNoteNo} · ${refund.creditNote.gstRate}% GST`
                        : ""}
                      {refund.declineReason ? ` · Reason: ${refund.declineReason}` : ""}
                    </span>
                    <strong>
                      {formatPaise(refund.amountPaise)}
                      {refund.order.package.level === 1
                        ? ` · fee ${formatPaise(refund.feePaise)}`
                        : ""}
                    </strong>
                  </li>
                ))}
                {refundSummary?.refunds.length === 0 ? <li>No package refunds yet.</li> : null}
              </ul>
            </section>

            <section className="wallet-section" id="add-money">
              <h2>Add money</h2>
              <p>
                Scan the company QR, confirm the payee name before paying, then submit the UTR and
                screenshot.
              </p>
              <form className="content-upload-form" onSubmit={submitTopUp}>
                <label className="form-field">
                  <span className="form-field__label">Amount (Rs.)</span>
                  <input
                    className="form-control"
                    inputMode="decimal"
                    onChange={(event) => setAmount(event.target.value)}
                    required
                    value={amount}
                  />
                </label>
                {companyQr ? (
                  <div className="wallet-qr">
                    <img alt="Company Add money QR code" src={companyQr.objectUrl} />
                    <p>
                      <strong>Payee name:</strong> {companyQr.payeeName}
                    </p>
                    <p>
                      <strong>UPI ID:</strong> {companyQr.upiId}
                    </p>
                    <p className="wallet-payee-warning">
                      Check that the payee name matches before you pay.
                    </p>
                    <a
                      className="button button--secondary"
                      download={companyQr.downloadName}
                      href={companyQr.objectUrl}
                    >
                      Download QR
                    </a>
                  </div>
                ) : (
                  <p className="content-message" role="status">
                    Payments are temporarily unavailable.
                  </p>
                )}
                <label className="form-field">
                  <span className="form-field__label">UTR / transaction reference</span>
                  <input
                    className="form-control"
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={12}
                    minLength={12}
                    onChange={(event) => setUtr(event.target.value)}
                    pattern="[0-9]{12}"
                    required
                    title="Enter exactly 12 digits."
                    value={utr}
                  />
                </label>
                <label className="form-field">
                  <span className="form-field__label">
                    Payment screenshot (PNG, JPEG, or WebP; up to 10 MB)
                  </span>
                  <input
                    accept="image/png,image/jpeg,image/webp"
                    className="form-control"
                    onChange={(event) => setScreenshot(event.target.files?.[0] ?? null)}
                    required
                    type="file"
                  />
                </label>
                <button
                  className="button button--primary"
                  disabled={busy || !companyQr}
                  type="submit"
                >
                  Submit Add money request
                </button>
              </form>
            </section>

            <div className="wallet-action-grid">
              <form className="content-upload-form" onSubmit={transfer}>
                <h2>Transfer to Main</h2>
                <p>One-way transfer from your own Withdraw wallet.</p>
                <label className="form-field">
                  <span className="form-field__label">Amount (Rs.)</span>
                  <input
                    className="form-control"
                    inputMode="decimal"
                    onChange={(event) => setTransferAmount(event.target.value)}
                    required
                    value={transferAmount}
                  />
                </label>
                <button className="button button--secondary" disabled={busy} type="submit">
                  Transfer
                </button>
              </form>
              <form className="content-upload-form" onSubmit={withdraw}>
                <h2>Request withdrawal</h2>
                <p>Minimum Rs. 500. Funds are reserved; this submits a request only.</p>
                <label className="form-field">
                  <span className="form-field__label">Amount (Rs.)</span>
                  <input
                    className="form-control"
                    inputMode="decimal"
                    onChange={(event) => setWithdrawAmount(event.target.value)}
                    required
                    value={withdrawAmount}
                  />
                </label>
                <button className="button button--secondary" disabled={busy} type="submit">
                  Request withdrawal
                </button>
              </form>
            </div>

            <section className="wallet-section" id="package-activation">
              <h2>Activate a package</h2>
              <p>
                Look up yourself or another member by User ID. The next package and full price are
                shown before confirmation.
              </p>
              <form className="content-upload-form" onSubmit={lookupTarget}>
                <label className="form-field">
                  <span className="form-field__label">Recipient User ID</span>
                  <input
                    className="form-control"
                    maxLength={9}
                    onChange={(event) => setTargetUserId(event.target.value)}
                    required
                    value={targetUserId}
                  />
                </label>
                <button className="button button--secondary" disabled={busy} type="submit">
                  Show next package
                </button>
              </form>
              {target ? (
                <article className="member-package-card wallet-confirm">
                  <p>
                    {target.fullName} · {target.userId}
                  </p>
                  <h3>
                    {target.nextPackage.name} (Level {target.nextPackage.level})
                  </h3>
                  <p>
                    {formatPaise(target.nextPackage.pricePaise)} including{" "}
                    {target.nextPackage.gstRate}% GST
                  </p>
                  {target.nextPackage.level === 1 ? (
                    <p>
                      Only the activated member may request a Starter refund within 24 hours and
                      before accessing its content. The admin decides with a reason. After a
                      decline, another request is available after two hours; the deadline extends
                      when needed. There can be at most three declines. If accepted, Rs. 99 is
                      deducted and Rs. 500 is credited to the activated member's Withdraw wallet. A
                      released sponsor bonus qualified only through this package blocks the request.
                    </p>
                  ) : (
                    <p>
                      {target.nextPackage.name} is not refundable. Eligible bonuses from this
                      activation, including the Rs. 250 Starter bonus, are released immediately.
                    </p>
                  )}
                  <button
                    className="button button--primary"
                    disabled={busy}
                    onClick={() => void activate()}
                    type="button"
                  >
                    Confirm and pay from Main
                  </button>
                </article>
              ) : null}
            </section>

            <section className="wallet-section">
              <h2>Add money requests</h2>
              <ul className="wallet-ledger">
                {summary.topUps.map((topUp) => (
                  <li key={topUp.id}>
                    <span>
                      {formatPaise(topUp.amountPaise)} · UTR {topUp.utr}
                    </span>
                    <strong>
                      {topUp.status}
                      {topUp.rejectionReason ? ` — ${topUp.rejectionReason}` : ""}
                    </strong>
                  </li>
                ))}
                {summary.topUps.length === 0 ? <li>No top-up requests yet.</li> : null}
              </ul>
            </section>

            <section className="wallet-section">
              <h2>Referral bonus history</h2>
              <ul className="wallet-ledger">
                {summary.bonusEntries.map((entry) => (
                  <li key={entry.id}>
                    <span>
                      {entry.package.name} · {entry.type} ·{" "}
                      {new Date(entry.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                      {entry.status === "PENDING" && entry.availableAt
                        ? ` · available after ${new Date(entry.availableAt).toLocaleString(
                            "en-IN",
                            { timeZone: "Asia/Kolkata" },
                          )}`
                        : ""}
                    </span>
                    <strong>
                      {entry.status.replace("_", " ")} · {formatPaise(entry.amountPaise)}
                    </strong>
                  </li>
                ))}
                {summary.bonusEntries.length === 0 ? <li>No referral bonuses yet.</li> : null}
              </ul>
            </section>

            <section className="wallet-section" id="main-wallet-details">
              <h2>Main wallet history</h2>
              <ul className="wallet-ledger">
                {summary.recentEntries.filter((entry) => entry.wallet === "MAIN").map((entry) => (
                  <li key={entry.id}>
                    <span>
                      {entry.wallet} · {entry.type} ·{" "}
                      {new Date(entry.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </span>
                    <strong>
                      {entry.direction === "CREDIT" ? "+" : "−"}
                      {formatPaise(entry.amountPaise)}
                    </strong>
                  </li>
                ))}
                {summary.recentEntries.every((entry) => entry.wallet !== "MAIN") ? <li>No Main wallet transactions yet.</li> : null}
              </ul>
            </section>

            <section className="wallet-section" id="withdraw-wallet-details">
              <h2>Withdraw wallet history</h2>
              <ul className="wallet-ledger">
                {summary.recentEntries.filter((entry) => entry.wallet === "WITHDRAW").map((entry) => (
                  <li key={entry.id}>
                    <span>
                      {entry.type} ·{" "}
                      {new Date(entry.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </span>
                    <strong>
                      {entry.direction === "CREDIT" ? "+" : "−"}
                      {formatPaise(entry.amountPaise)}
                    </strong>
                  </li>
                ))}
                {summary.recentEntries.every((entry) => entry.wallet !== "WITHDRAW") ? <li>No Withdraw wallet transactions yet.</li> : null}
              </ul>
            </section>
          </>
        ) : null}
    </main>
  );
}

export function AdminQrTopUpsPage() {
  const [topUps, setTopUps] = useState<AdminTopUp[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const navigate = useNavigate();

  async function loadTopUps() {
    const response = await fetch(`${apiBase()}/admin/wallets`, { credentials: "include" });
    if (!response.ok) throw new Error(await responseError(response));
    setTopUps((await response.json()) as AdminTopUp[]);
  }

  useEffect(() => {
    let active = true;
    void fetchSession()
      .then(async (session) => {
        if (!active) return;
        if (!session) {
          navigate("/login", { replace: true });
          return;
        }
        if (session.role !== "admin") {
          navigate("/dashboard", { replace: true });
          return;
        }
        await loadTopUps();
      })
      .catch((requestError: unknown) => {
        if (active)
          setError(
            requestError instanceof Error ? requestError.message : "Unable to load requests",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  async function decide(id: string, decision: "approve" | "reject") {
    setBusyId(id);
    setError("");
    setMessage("");
    try {
      await sendWalletRequest(`/admin/wallets/qr-top-ups/${encodeURIComponent(id)}/${decision}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reasons[id] ?? "" }),
      });
      await loadTopUps();
      setMessage(decision === "approve" ? "Top-up approved and credited." : "Top-up rejected.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Review failed");
    } finally {
      setBusyId("");
    }
  }

  return (
    <main className="account-page section-shell content-page">
      <section className="account-card content-card">
        <p className="eyebrow">Admin</p>
        <h1>Add money review</h1>
        <p>
          Check each submitted UTR and private screenshot against the bank statement before
          approving.
        </p>
        {loading ? <p role="status">Loading top-up requests…</p> : null}
        {error ? (
          <p className="content-message content-message--error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="content-message" role="status">
            {message}
          </p>
        ) : null}
        <div className="wallet-admin-list">
          {topUps.map((topUp) => (
            <article className="member-package-card" key={topUp.id}>
              <div className="content-row">
                <div>
                  <p className="eyebrow">
                    {topUp.user.fullName} · {topUp.user.userId}
                  </p>
                  <h2>
                    {formatPaise(topUp.amountPaise)} · UTR {topUp.utr}
                  </h2>
                </div>
                <span className="package-status">{topUp.status}</span>
              </div>
              <p>
                Submitted{" "}
                {new Date(topUp.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              </p>
              <ProtectedImage
                className="wallet-proof"
                alt={`Private payment screenshot for UTR ${topUp.utr}`}
                imageUrl={topUp.screenshotUrl}
              />
              {topUp.reviewReason ? <p>Review reason: {topUp.reviewReason}</p> : null}
              {topUp.status === "PENDING" ? (
                <div className="wallet-review-actions">
                  <button
                    className="button button--primary"
                    disabled={busyId === topUp.id || !(reasons[topUp.id] ?? "").trim()}
                    onClick={() => void decide(topUp.id, "approve")}
                    type="button"
                  >
                    Approve and credit
                  </button>
                  <label className="form-field">
                    <span className="form-field__label">Reason for decision</span>
                    <input
                      className="form-control"
                      maxLength={500}
                      onChange={(event) =>
                        setReasons((current) => ({ ...current, [topUp.id]: event.target.value }))
                      }
                      value={reasons[topUp.id] ?? ""}
                    />
                  </label>
                  <button
                    className="button button--secondary"
                    disabled={busyId === topUp.id || !(reasons[topUp.id] ?? "").trim()}
                    onClick={() => void decide(topUp.id, "reject")}
                    type="button"
                  >
                    Reject
                  </button>
                </div>
              ) : null}
            </article>
          ))}
          {!loading && topUps.length === 0 ? <p>No Add money requests.</p> : null}
        </div>
        <Link className="button button--secondary" to="/admin">
          Back to admin
        </Link>
      </section>
    </main>
  );
}

export function AdminPaymentSettingsPage() {
  const [history, setHistory] = useState<CompanyPaymentQrRevision[]>([]);
  const [payeeName, setPayeeName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [password, setPassword] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const qrFileInput = useRef<HTMLInputElement | null>(null);

  async function loadHistory() {
    const response = await fetch(`${apiBase()}/admin/wallets/company-qr`, {
      credentials: "include",
    });
    if (!response.ok) throw new Error(await responseError(response));
    setHistory((await response.json()) as CompanyPaymentQrRevision[]);
  }

  useEffect(() => {
    let active = true;
    void fetchSession()
      .then(async (session) => {
        if (!active) return;
        if (!session) {
          navigate("/login", { replace: true });
          return;
        }
        if (session.role !== "admin") {
          navigate("/dashboard", { replace: true });
          return;
        }
        await loadHistory();
      })
      .catch((requestError: unknown) => {
        if (active)
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load payment settings",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  async function saveCompanyQr(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!image) {
      setError("Choose a company QR image.");
      return;
    }
    if (image.size > 2 * 1024 * 1024) {
      setError("Company QR image must be 2 MB or smaller.");
      return;
    }

    setBusy(true);
    try {
      const body = new FormData();
      body.set("payeeName", payeeName);
      body.set("upiId", upiId);
      body.set("password", password);
      body.set("qrImage", image);
      await sendWalletRequest("/admin/wallets/company-qr", { method: "POST", body });
      await loadHistory();
      setPassword("");
      setImage(null);
      setPreviewUrl("");
      if (qrFileInput.current) qrFileInput.current.value = "";
      setMessage("Company payment QR updated. Previous versions remain in the history.");
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not update payment QR",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account-page section-shell content-page">
      <section className="account-card content-card">
        <p className="eyebrow">Admin</p>
        <h1>Payment settings</h1>
        <p>Upload or replace the company Add money QR and confirm the payee details.</p>
        {loading ? <p role="status">Loading payment settings…</p> : null}
        {error ? (
          <p className="content-message content-message--error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="content-message" role="status">
            {message}
          </p>
        ) : null}

        <form className="content-upload-form" onSubmit={saveCompanyQr}>
          <label className="form-field">
            <span className="form-field__label">Payee name</span>
            <input
              autoComplete="organization"
              className="form-control"
              maxLength={160}
              onChange={(event) => setPayeeName(event.target.value)}
              required
              value={payeeName}
            />
          </label>
          <label className="form-field">
            <span className="form-field__label">UPI ID</span>
            <input
              autoComplete="off"
              className="form-control"
              maxLength={255}
              onChange={(event) => setUpiId(event.target.value)}
              required
              value={upiId}
            />
          </label>
          <label className="form-field">
            <span className="form-field__label">
              Company QR image (PNG, JPEG, or WebP; max 2 MB)
            </span>
            <input
              accept="image/png,image/jpeg,image/webp"
              className="form-control"
              ref={qrFileInput}
              onChange={(event) => {
                const nextImage = event.target.files?.[0] ?? null;
                setImage(nextImage);
                setPreviewUrl(nextImage ? URL.createObjectURL(nextImage) : "");
              }}
              required
              type="file"
            />
          </label>
          {previewUrl ? (
            <div className="wallet-qr">
              <p className="form-field__label">Selected image preview</p>
              <img
                className="company-qr-preview"
                src={previewUrl}
                alt="Selected company QR preview"
              />
            </div>
          ) : null}
          <label className="form-field">
            <span className="form-field__label">Confirm with your admin password</span>
            <input
              autoComplete="current-password"
              className="form-control"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <button className="button button--primary" disabled={busy || loading} type="submit">
            {history.length ? "Replace company QR" : "Upload company QR"}
          </button>
        </form>

        <section className="wallet-section">
          <h2>QR history</h2>
          {history.length ? (
            <div className="company-qr-history">
              {history.map((revision) => (
                <article className="member-package-card" key={revision.id}>
                  <ProtectedImage
                    imageUrl={revision.imageUrl}
                    alt={`Company QR revision ${revision.id}`}
                  />
                  <p>
                    <strong>{revision.payeeName}</strong> · {revision.upiId}
                  </p>
                  <p>
                    Changed by {revision.changedBy.name} ({revision.changedBy.loginId}) ·{" "}
                    {new Date(revision.createdAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                  {revision.id === history[0]?.id ? <strong>Current QR</strong> : null}
                </article>
              ))}
            </div>
          ) : (
            <p>
              No company QR is configured. Add money submissions remain disabled until one is
              uploaded.
            </p>
          )}
        </section>
        <Link className="button button--secondary" to="/admin">
          Back to admin
        </Link>
      </section>
    </main>
  );
}

export function AdminRefundsPage() {
  const [refunds, setRefunds] = useState<AdminRefund[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyRefundId, setBusyRefundId] = useState("");
  const [declineReasons, setDeclineReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  async function loadRefunds() {
    const response = await fetch(`${apiBase()}/admin/refunds`, { credentials: "include" });
    if (!response.ok) throw new Error(await responseError(response));
    setRefunds((await response.json()) as AdminRefund[]);
  }

  async function resolveRefund(refundId: string, decision: "accept" | "decline") {
    setBusyRefundId(refundId);
    setError("");
    setMessage("");
    try {
      const reason = declineReasons[refundId]?.trim();
      const response = await sendWalletRequest(
        `/admin/refunds/${encodeURIComponent(refundId)}/${decision}`,
        {
          method: "POST",
          ...(decision === "decline"
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reason }),
              }
            : {}),
        },
      );
      await response.json();
      setMessage(
        decision === "accept" ? "Refund accepted." : "Refund declined and member notified.",
      );
      await loadRefunds();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to resolve refund");
    } finally {
      setBusyRefundId("");
    }
  }

  useEffect(() => {
    let active = true;
    void fetchSession()
      .then(async (session) => {
        if (!active) return;
        if (!session) {
          navigate("/login", { replace: true });
          return;
        }
        if (session.role !== "admin") {
          navigate("/dashboard", { replace: true });
          return;
        }
        await loadRefunds();
      })
      .catch((requestError: unknown) => {
        if (active)
          setError(requestError instanceof Error ? requestError.message : "Unable to load refunds");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="account-page section-shell content-page">
      <section className="account-card content-card">
        <p className="eyebrow">Admin</p>
        <h1>Package refunds</h1>
        {loading ? <p role="status">Loading refunds…</p> : null}
        {message ? (
          <p className="content-message" role="status">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="content-message content-message--error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="wallet-admin-list">
          {refunds.map((refund) => (
            <article className="member-package-card" key={refund.id}>
              <div className="content-row">
                <div>
                  <p className="eyebrow">
                    {refund.order.user.fullName} · {refund.order.user.userId}
                  </p>
                  <h2>
                    {refund.order.package.name} · {formatPaise(refund.amountPaise)}
                    {refund.order.package.level === 1 ? " net" : ""}
                  </h2>
                </div>
                <span className="package-status">{refund.status}</span>
              </div>
              <p>
                Activated member: {refund.order.user.userId}. Payer:{" "}
                {refund.order.payer
                  ? `${refund.order.payer.fullName} · ${refund.order.payer.userId}`
                  : "Unavailable"}
              </p>
              {refund.order.package.level === 1 ? (
                <p>
                  Refund fee: {formatPaise(refund.feePaise)} · Declines for this activation:{" "}
                  {refund.declineCount} of 3
                </p>
              ) : null}
              {refund.status === "requested" && refund.order.package.level === 1 ? (
                <p>
                  Pending request. Access and upgrades are paused; related bonuses are held, and
                  this Starter placement waits while others continue.
                </p>
              ) : null}
              {refund.declineReason ? <p>Decline reason: {refund.declineReason}</p> : null}
              <p>
                Credit note: {refund.creditNote?.creditNoteNo ?? "Unavailable"} ·{" "}
                {refund.creditNote?.recipientName ?? "No recipient"} ·{" "}
                {refund.creditNote ? `${refund.creditNote.gstRate}% GST` : "GST rate unavailable"}
              </p>
              {refund.creditNote?.invoiceNo ? (
                <p>Original invoice: {refund.creditNote.invoiceNo}</p>
              ) : null}
              {refund.creditNote && refund.order.package.level === 1 ? (
                <p>
                  Credit note amount: {formatPaise(refund.creditNote.amountPaise)} net, fee recorded
                  separately.
                </p>
              ) : null}
              <p>
                Payer notification: {refund.payerNotificationStatus}
                {refund.payerNotifiedAt
                  ? ` · ${new Date(refund.payerNotifiedAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}`
                  : ""}
              </p>
              <p>
                Requested{" "}
                {new Date(refund.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                {refund.resolvedAt
                  ? ` · Resolved ${new Date(refund.resolvedAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}`
                  : ""}
              </p>
              {refund.status === "requested" && refund.order.package.level === 1 ? (
                <div className="content-upload-form">
                  <button
                    className="button button--primary"
                    disabled={busyRefundId !== ""}
                    onClick={() => void resolveRefund(refund.id, "accept")}
                    type="button"
                  >
                    {busyRefundId === refund.id ? "Saving…" : "Accept refund"}
                  </button>
                  <label className="form-field">
                    <span className="form-field__label">Decline reason</span>
                    <textarea
                      className="form-control"
                      maxLength={500}
                      onChange={(event) =>
                        setDeclineReasons((current) => ({
                          ...current,
                          [refund.id]: event.target.value,
                        }))
                      }
                      required
                      value={declineReasons[refund.id] ?? ""}
                    />
                  </label>
                  <button
                    className="button button--secondary"
                    disabled={
                      busyRefundId !== "" ||
                      refund.declineCount >= 3 ||
                      !declineReasons[refund.id]?.trim()
                    }
                    onClick={() => void resolveRefund(refund.id, "decline")}
                    type="button"
                  >
                    Decline with reason
                  </button>
                </div>
              ) : null}
            </article>
          ))}
          {!loading && refunds.length === 0 ? <p>No package refunds.</p> : null}
        </div>
        <Link className="button button--secondary" to="/admin">
          Back to admin
        </Link>
      </section>
    </main>
  );
}
