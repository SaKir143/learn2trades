import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../src/styles/index.css";
import "../src/styles/member-dashboard.css";

export const metadata: Metadata = {
  title: "Learn 2 Trades",
  description: "Learn about trading and share markets with Learn 2 Trades.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
