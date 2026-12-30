/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#101418",
        surface: "#171d24",
        "surface-2": "#1e262f",
        border: "#2a3440",
        text: "#e7edf3",
        muted: "#8b98a5",
        accent: "#3d9a50",
        "accent-strong": "#4ade80",
      },
    },
  },
  plugins: [],
};
