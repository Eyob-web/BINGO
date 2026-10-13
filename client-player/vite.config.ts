import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      targets: {
        // Forces Tailwind v4 to convert modern CSS into standard RGB for Mac Telegram Desktop
        safari: (13 << 16) 
      }
    }
  },
  build: {
    cssMinify: 'lightningcss',
    target: ['es2020', 'safari13']
  }
});