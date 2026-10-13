import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Specifically target old Safari (Mac Telegram WebView uses this engine)
    cssTarget: 'safari11', 
    target: ['es2020', 'safari11']
  }
})