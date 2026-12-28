import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// In development the page runs on 5173 and Spring Boot on 8080.
// Set BACKEND to use another server, for example the free test one.
// The proxy forwards backend calls, so the browser only sees one address.
const backend = process.env.BACKEND ?? 'localhost:8080'

// npm run build:site makes the page for a static site, which never sleeps. It calls the server at this address.
const server = process.env.SERVER_LINK ?? 'https://karunaadu-live.onrender.com'

/** Puts the languages and the Kannada lines next to the page, so it does not need the server to open. */
const prepared: Plugin = {
  name: 'prepared-texts',
  generateBundle() {
    const from = new URL('../backend/src/main/resources/', import.meta.url)
    const files = ['languages.json', 'kannada-lines.json', ...readdirSync(new URL('texts/', from)).map((name) => `texts/${name}`)]
    for (const name of files) this.emitFile({ type: 'asset', fileName: `prepared/${name}`, source: readFileSync(new URL(name, from)) })
  },
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'site' && prepared],
  define: { 'import.meta.env.VITE_SERVER': JSON.stringify(mode === 'site' ? server : '') },
  // Also for phones and laptops that have not been updated since 2021.
  build: { target: ['chrome92', 'edge92', 'firefox90', 'safari15.4'] },
  // The test page may run next to the normal one, so it keeps its own temporary files.
  cacheDir: process.env.BACKEND ? 'node_modules/.vite-test' : undefined,
  server: {
    proxy: {
      // As an object, so the server still sees the address of this page and knows it is ours.
      '/api': { target: `http://${backend}` },
      '/ws': { target: `ws://${backend}`, ws: true },
    },
  },
}))
