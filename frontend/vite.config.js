import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  envPrefix: 'VITE_',
  define: {
    'import.meta.env.CASHFREE_APP_ID': JSON.stringify(process.env.CASHFREE_APP_ID || ''),
  },
  server: {
    port: 3000, // Optional: sets a specific port
    host: true  // Optional: helps with mobile testing on the same network
  },
  build: {
    outDir: 'dist', // Ensures Capacitor looks in the right place
    target: 'es2015', // Transpiles optional chaining for older Android WebViews
  }
})