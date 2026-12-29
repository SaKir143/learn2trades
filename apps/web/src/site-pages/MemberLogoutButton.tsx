import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiBase, fetchCsrf } from "./AccountPages";

function messageFromBody(body: unknown) {
  if (typeof body !== "object" || body === null) return null;
  if ("message" in body && typeof body.message === "string") return body.message;
  if (
    "error" in body &&
    typeof body.error === "object" &&
    body.error !== null &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return body.error.message;
  }
  return null;
}

export function MemberLogoutButton() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const csrfToken = await fetchCsrf();
      const response = await fetch(`${apiBase()}/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRF-Token": csrfToken },
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => ({}));
        throw new Error(messageFromBody(body) ?? "Unable to log out.");
      }
      navigate("/login", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to log out.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="member-logout-control">
      <button
        className="member-icon-button"
        type="button"
        aria-label="Log out"
        title="Log out"
        disabled={busy}
        onClick={() => void logout()}
      >
        <img src="/assets/icons/shutdown-icon.svg" alt="" />
      </button>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
