import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      targets: {
        safari: (13 << 16) // Forces CSS compatibility for Mac Telegram Desktop
      }
    }
  },
  build: {
    cssMinify: 'lightningcss',
    target: ['es2020', 'safari13']
  }
});