import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Review strip: two identical lists side by side, slid by one list's
      // width, so the loop has no visible jump.
      keyframes: {
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
      },
      animation: {
        marquee: "marquee 60s linear infinite",
      },
      colors: {
        cream: "#FBF7EE",
        "cream-dim": "#F4EFE6",
        espresso: "#2B2421",
        // DEFAULT is the brand terracotta darkened just enough for 4.5:1
        // contrast with white text and on cream (was #C85A32, 4.2:1).
        terracotta: {
          DEFAULT: "#B04E2A",
          dark: "#93391A",
        },
        sage: {
          DEFAULT: "#5A6E48",
          light: "#D0E7B8",
        },
        honey: "#DDA743",
        "card-border": "#EBE2D3",
      },
      fontFamily: {
        serif: ["var(--font-newsreader)", "Georgia", "serif"],
        sans: ["var(--font-jakarta)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
