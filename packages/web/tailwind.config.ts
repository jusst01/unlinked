import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#071126",
        navySurface: "#0E1C38",
        navyBorder: "#1D3158",
        paper: "#F4F7FB",
        surface: "#FFFFFF",
        subtle: "#EBF1FA",
        border: "#DCE4F0",
        ink: "#0B1324",
        muted: "#52607A",
        cobalt: "#2557D6",
        cobaltHover: "#1D46B8",
        emeraldPass: "#0D9488",
        vermilion: "#DC2626",
        amberBnb: "#D97706",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 2px rgba(11,19,36,0.04), 0 12px 32px -18px rgba(11,19,36,0.14)",
        panelDark: "0 18px 48px -24px rgba(0,0,0,0.65)",
      },
    },
  },
  plugins: [],
};

export default config;
