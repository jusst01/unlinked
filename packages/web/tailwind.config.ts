import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "rgb(var(--paper) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        subtle: "rgb(var(--subtle) / <alpha-value>)",
        border: "rgb(var(--border) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        cobalt: "rgb(var(--cobalt) / <alpha-value>)",
        cobaltHover: "rgb(var(--cobalt-hover) / <alpha-value>)",
        emeraldPass: "rgb(var(--emerald-pass) / <alpha-value>)",
        emeraldSolid: "rgb(var(--emerald-solid) / <alpha-value>)",
        vermilion: "rgb(var(--vermilion) / <alpha-value>)",
        vermilionSolid: "rgb(var(--vermilion-solid) / <alpha-value>)",
        amberBnb: "rgb(var(--amber-bnb) / <alpha-value>)",
        codeBg: "rgb(var(--code-bg) / <alpha-value>)",
        codeBorder: "rgb(var(--code-border) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        panel: "var(--shadow-panel)",
      },
    },
  },
  plugins: [],
};

export default config;
