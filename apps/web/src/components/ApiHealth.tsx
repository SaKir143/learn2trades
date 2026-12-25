"use client";

import { useEffect, useState } from "react";
import { healthResponseSchema } from "@learn2trades/shared";

type HealthState = "checking" | "online" | "offline";

export function ApiHealth() {
  const [state, setState] = useState<HealthState>("checking");

  useEffect(() => {
    const controller = new AbortController();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

    fetch(`${apiUrl.replace(/\/$/, "")}/health`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Health endpoint returned ${response.status}`);
        }
        const result: unknown = await response.json();
        return healthResponseSchema.parse(result);
      })
      .then(() => setState("online"))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setState("offline");
      });

    return () => controller.abort();
  }, []);

  const label = {
    checking: "Checking service",
    online: "Service online",
    offline: "Service unavailable",
  }[state];

  return (
    <div className={`api-health api-health--${state}`} role="status" aria-live="polite">
      <span className="api-health__dot" aria-hidden="true" />
      {label}
    </div>
  );
}
