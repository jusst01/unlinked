import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#FAF9F6",
        surface: "#FFFFFF",
        subtle: "#F3F1EC",
        border: "#E4E2DC",
        ink: "#111214",
        muted: "#575B66",
        emeraldPass: "#0E7C5B",
        vermilion: "#C83E2B",
        amberBnb: "#B7791F",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
