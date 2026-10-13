import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      targets: {
        safari: (12 << 16), // Downlevel to older Safari
        chrome: (70 << 16)  // Downlevel to older Chrome Webview
      }
    }
  },
  build: {
    cssMinify: 'lightningcss',
    target: ['es2015', 'safari12', 'chrome70']
  }
});