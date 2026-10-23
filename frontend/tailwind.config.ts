import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      keyframes: {
        wiggle: {
          "0%, 85%, 100%": { transform: "rotate(0deg)" },
          "88%": { transform: "rotate(-10deg)" },
          "91%": { transform: "rotate(9deg)" },
          "94%": { transform: "rotate(-6deg)" },
          "97%": { transform: "rotate(3deg)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
