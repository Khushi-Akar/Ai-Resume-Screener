/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#2D6BE4',
        success: '#0F8A6E',
        danger: '#C0392B',
      }
    },
  },
  plugins: [],
}