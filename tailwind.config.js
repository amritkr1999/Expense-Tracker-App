/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: {
          dark: '#0B0F17',
          light: '#F8FAFC',
        },
        card: {
          dark: '#131A26',
          light: '#FFFFFF',
        },
        elevated: {
          dark: '#1A2333',
          light: '#F1F5F9',
        },
        emerald: {
          DEFAULT: '#10B981',
        },
        amber: {
          DEFAULT: '#F59E0B',
        },
        rose: {
          DEFAULT: '#EF4444',
        },
        cobalt: {
          DEFAULT: '#3B82F6',
        },
      },
    },
  },
  plugins: [],
};
