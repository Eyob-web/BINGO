import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // Forces CSS to be compatible with Mac Telegram WebView
    cssTarget: ['chrome61', 'safari11'],
    target: ['es2020', 'safari11'],
  }
});