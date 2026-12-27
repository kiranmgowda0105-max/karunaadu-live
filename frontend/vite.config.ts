import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the page runs on 5173 and Spring Boot on 8080.
// The proxy forwards backend calls, so the browser only sees one address.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': { target: 'ws://localhost:8080', ws: true },
    },
  },
})
