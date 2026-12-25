"use client";

import dynamic from "next/dynamic";

const ExistingSite = dynamic(() => import("../../src/App"), { ssr: false });

export default function Page() {
  return <ExistingSite />;
}
