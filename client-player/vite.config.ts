import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    // This strictly forces CSS compatibility for older Safari (Mac Telegram WebView)
    cssTarget: ['chrome61', 'safari11'],
    target: ['es2020', 'safari11']
  }
});