import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#06070d",
          900: "#0b0d18",
          800: "#11142a",
          700: "#1a1d3a",
        },
        sun: {
          50:  "#FFFCEB",
          100: "#FFF6C9",
          200: "#FFE98A",
          300: "#FFD659",
          400: "#FFB72E",
          500: "#FF8A0A",
          600: "#E65A00",
        },
        dusk: {
          400: "#7C5CFF",
          500: "#5B3DF5",
          600: "#3F22D6",
        },
      },
      fontFamily: {
        display: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Inter"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 80px -10px rgba(255,183,46,0.45)",
        ring: "inset 0 0 0 1px rgba(255,255,255,0.08)",
      },
      backgroundImage: {
        "grid":
          "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
        "radial-sun":
          "radial-gradient(circle at 30% 20%, rgba(255,183,46,0.25), transparent 50%), radial-gradient(circle at 70% 80%, rgba(124,92,255,0.25), transparent 55%)",
      },
      animation: {
        "float-slow": "float 9s ease-in-out infinite",
        "spin-slow": "spin 30s linear infinite",
        "shimmer": "shimmer 2.4s linear infinite",
      },
      keyframes: {
        float: {
          "0%,100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
