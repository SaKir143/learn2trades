import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "var(--bg-base)",
        surface: "var(--surface)",
        "surface-alt": "var(--surface-alt)",
        purple: {
          deep: "var(--deep-purple)",
          primary: "var(--primary)",
          dark: "var(--primary-dark)",
          light: "var(--accent-light)",
        },
        ink: {
          DEFAULT: "var(--text-body)",
          strong: "var(--text-heading)",
          muted: "var(--text-muted)",
        },
      },
      fontFamily: {
        sans: ["Roboto", "system-ui", "sans-serif"],
      },
      maxWidth: {
        site: "1200px",
      },
      boxShadow: {
        "purple-soft": "0 4px 12px rgba(123,72,255,.15)",
        "purple-glow": "0 6px 18px rgba(123,72,255,.35)",
      },
    },
  },
  plugins: [],
} satisfies Config;
