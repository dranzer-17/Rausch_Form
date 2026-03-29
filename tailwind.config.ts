import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        rausch: {
          navy: "#003B95",
          orange: "#F4911E",
        },
      },
      boxShadow: {
        card: "0 4px 24px rgba(0, 59, 149, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
