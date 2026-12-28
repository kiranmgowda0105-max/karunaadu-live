import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the page runs on 5173 and Spring Boot on 8080.
// Set BACKEND to use another server, for example the free test one.
// The proxy forwards backend calls, so the browser only sees one address.
const backend = process.env.BACKEND ?? 'localhost:8080'

export default defineConfig({
  plugins: [react()],
  // Also for phones and laptops that have not been updated since 2021.
  build: { target: ['chrome92', 'edge92', 'firefox90', 'safari15.4'] },
  // The test page may run next to the normal one, so it keeps its own temporary files.
  cacheDir: process.env.BACKEND ? 'node_modules/.vite-test' : undefined,
  server: {
    proxy: {
      '/api': `http://${backend}`,
      '/ws': { target: `ws://${backend}`, ws: true },
    },
  },
})
