import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiBase, fetchCsrf, fetchSession } from "./AccountPages";

type MaterialType = "EBOOK" | "VIDEO";

type ContentItem = {
  id: string;
  type: MaterialType;
  title: string;
  createdAt: string;
  assignedPackage: { level: number; name: string } | null;
};

type AdminPackage = {
  id: string;
  level: number;
  name: string;
  materials: Omit<ContentItem, "assignedPackage">[];
};

type MemberPackage = {
  level: number;
  name: string;
  pricePaise: number;
  gstRate: number;
  owned: boolean;
  canPurchase: boolean;
  materials: { type: MaterialType; title: string }[];
};

const ebookLimits: Record<number, number> = { 1: 3, 2: 6, 3: 3, 4: 6 };

async function readError(response: Response) {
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

async function sendContentRequest(path: string, options: RequestInit = {}) {
  const csrfToken = await fetchCsrf();
  const response = await fetch(`${apiBase()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...options.headers,
      "X-CSRF-Token": csrfToken,
    },
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return response;
}

export function MemberPackagesPage() {
  const [packages, setPackages] = useState<MemberPackage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const navigate = useNavigate();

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
        setAuthorized(true);
        const response = await fetch(`${apiBase()}/packages`, { credentials: "include" });
        if (!response.ok) throw new Error(await readError(response));
        const result = (await response.json()) as { packages: MemberPackage[] };
        if (active) setPackages(result.packages);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error ? requestError.message : "Unable to load packages",
          );
        }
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
        <p className="eyebrow">Your learning path</p>
        <h1>Packages</h1>
        <p>See every package, its full price, and the next package available to your account.</p>
        {!authorized && loading ? <p role="status">Checking session…</p> : null}
        {error ? (
          <p className="content-message content-message--error" role="alert">
            {error}
          </p>
        ) : null}
        {loading && authorized ? <p role="status">Loading packages…</p> : null}
        {!loading && !error ? (
          <div className="member-package-grid">
            {packages.map((item) => (
              <article className="member-package-card" key={item.level}>
                <div className="content-row">
                  <div>
                    <p className="eyebrow">Level {item.level}</p>
                    <h2>{item.name}</h2>
                  </div>
                  <span
                    className={`package-status${item.canPurchase ? " package-status--next" : ""}`}
                  >
                    {item.owned ? "Owned" : item.canPurchase ? "Next package" : "Locked"}
                  </span>
                </div>
                <p className="member-package-price">
                  Rs. {(item.pricePaise / 100).toLocaleString("en-IN")}
                </p>
                <p className="tax-note">Full price, including {item.gstRate}% GST</p>
                <ul className="content-material-list">
                  {item.materials.map((material, index) => (
                    <li key={`${material.type}-${material.title}-${index}`}>
                      <span>{material.type === "EBOOK" ? "eBook" : "Video"}</span>
                      <strong>{material.title}</strong>
                    </li>
                  ))}
                  {item.materials.length === 0 ? (
                    <li>Content details will be added soon.</li>
                  ) : null}
                </ul>
                {item.canPurchase ? (
                  <>
                    <p className="content-note">
                      This is the only package currently eligible for purchase. Activate it from
                      your Main wallet.
                    </p>
                    <Link className="button button--secondary" to="/dashboard/wallet">
                      Activate from Main wallet
                    </Link>
                  </>
                ) : !item.owned ? (
                  <p className="content-note">
                    Purchase the previous package first to unlock this level.
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        ) : null}
        <Link className="button button--secondary" to="/dashboard">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}

export function AdminContentManagementPage() {
  const [packages, setPackages] = useState<AdminPackage[]>([]);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [type, setType] = useState<MaterialType>("EBOOK");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [selection, setSelection] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const uploadForm = useRef<HTMLFormElement>(null);
  const navigate = useNavigate();

  async function loadContent() {
    const response = await fetch(`${apiBase()}/admin/content`, { credentials: "include" });
    if (!response.ok) throw new Error(await readError(response));
    const result = (await response.json()) as {
      packages: AdminPackage[];
      contentItems: ContentItem[];
    };
    setPackages(result.packages);
    setContentItems(result.contentItems);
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
        setAuthorized(true);
        await loadContent();
      })
      .catch((requestError: unknown) => {
        if (active)
          setError(requestError instanceof Error ? requestError.message : "Unable to load content");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const unassignedItems = useMemo(
    () => contentItems.filter((item) => item.assignedPackage === null),
    [contentItems],
  );

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const body = new FormData();
      body.set("type", type);
      body.set("title", title);
      body.set("file", file);
      await sendContentRequest("/admin/content/upload", { method: "POST", body });
      setTitle("");
      setFile(null);
      uploadForm.current?.reset();
      await loadContent();
      setMessage("Content uploaded privately. Assign it to a package below.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function assign(item: AdminPackage, contentItemId: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await sendContentRequest(
        `/admin/content/${encodeURIComponent(contentItemId)}/packages/${item.level}`,
        { method: "POST" },
      );
      await loadContent();
      setSelection((current) => ({ ...current, [item.level]: "" }));
      setMessage(`Material assigned to ${item.name}.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  }

  async function unassign(item: AdminPackage, contentItemId: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await sendContentRequest(
        `/admin/content/${encodeURIComponent(contentItemId)}/packages/${item.level}`,
        { method: "DELETE" },
      );
      await loadContent();
      setMessage(`Material removed from ${item.name}.`);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not remove assignment",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account-page section-shell content-page">
      <section className="account-card content-card">
        <p className="eyebrow">Admin</p>
        <h1>Content management</h1>
        <p>Upload private eBooks or protected videos, then assign each material to one package.</p>
        {loading ? <p role="status">Checking session and loading content…</p> : null}
        {authorized ? (
          <>
            <form className="content-upload-form" onSubmit={upload} ref={uploadForm}>
              <label className="form-field">
                <span className="form-field__label">Content type</span>
                <select
                  className="form-control"
                  value={type}
                  onChange={(event) => {
                    setType(event.target.value as MaterialType);
                    setFile(null);
                  }}
                >
                  <option value="EBOOK">eBook (PDF, up to 20 MB)</option>
                  <option value="VIDEO">Video (MP4 or WebM, up to 500 MB)</option>
                </select>
              </label>
              <label className="form-field">
                <span className="form-field__label">Title</span>
                <input
                  className="form-control"
                  maxLength={200}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Trading fundamentals"
                  required
                  value={title}
                />
              </label>
              <label className="form-field">
                <span className="form-field__label">File</span>
                <input
                  accept={
                    type === "EBOOK" ? "application/pdf,.pdf" : "video/mp4,video/webm,.mp4,.webm"
                  }
                  className="form-control"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  required
                  type="file"
                />
              </label>
              <button className="button button--primary" disabled={busy} type="submit">
                {busy ? "Uploading…" : "Upload content"}
              </button>
            </form>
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
            <div className="admin-package-grid">
              {packages.map((item) => {
                const assignedEbooks = item.materials.filter(
                  (material) => material.type === "EBOOK",
                ).length;
                const ebookRoom = assignedEbooks < ebookLimits[item.level];
                const available = unassignedItems.filter((content) =>
                  content.type === "VIDEO" ? item.level >= 3 : ebookRoom,
                );
                return (
                  <article className="member-package-card" key={item.id}>
                    <div className="content-row">
                      <div>
                        <p className="eyebrow">Level {item.level}</p>
                        <h2>{item.name}</h2>
                      </div>
                      <span className="package-status">
                        {assignedEbooks}/{ebookLimits[item.level]} eBooks
                      </span>
                    </div>
                    <ul className="admin-material-list">
                      {item.materials.map((material) => (
                        <li key={material.id}>
                          <span>
                            {material.type === "EBOOK" ? "eBook" : "Video"} · {material.title}
                          </span>
                          <button
                            className="button button--ghost"
                            disabled={busy}
                            onClick={() => void unassign(item, material.id)}
                            type="button"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                    {available.length > 0 ? (
                      <div className="assignment-controls">
                        <select
                          aria-label={`Material to assign to ${item.name}`}
                          className="form-control"
                          onChange={(event) =>
                            setSelection((current) => ({
                              ...current,
                              [item.level]: event.target.value,
                            }))
                          }
                          value={selection[item.level] ?? ""}
                        >
                          <option value="">Select unassigned material</option>
                          {available.map((content) => (
                            <option key={content.id} value={content.id}>
                              {content.type === "EBOOK" ? "eBook" : "Video"} · {content.title}
                            </option>
                          ))}
                        </select>
                        <button
                          className="button button--secondary"
                          disabled={busy || !selection[item.level]}
                          onClick={() => void assign(item, selection[item.level] ?? "")}
                          type="button"
                        >
                          Assign material
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
            <Link className="button button--secondary" to="/admin">
              Back to admin
            </Link>
          </>
        ) : null}
      </section>
    </main>
  );
}
