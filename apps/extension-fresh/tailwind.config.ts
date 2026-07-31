import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./sidepanel.tsx",
    "./options.tsx",
    "./contents/**/*.{ts,tsx}",
  ],
  // Disable Preflight so the CSUI (selection popup) injected CSS does
  // not reset styles on the host web page.
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
          950: "#172554",
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-in-out",
        "fade-out": "fade-out 150ms ease-in-out",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "fade-out": {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
