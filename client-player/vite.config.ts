import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      targets: {
        safari: (11 << 16), // Force older Safari compat for Mac Telegram
        chrome: (60 << 16),
        ios_saf: (11 << 16)
      }
    }
  },
  build: {
    cssMinify: 'lightningcss',
    target: ['es2015', 'safari11', 'chrome60']
  }
});