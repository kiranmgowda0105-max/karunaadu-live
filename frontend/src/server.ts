import { useSyncExternalStore } from 'react'

/**
 * Where Spring Boot runs. Empty when it also serves this page.
 * On the static site (npm run build:site) the page has its own address, so it opens even while the server sleeps.
 */
const SERVER: string = import.meta.env?.VITE_SERVER ?? ''
const TRY_AGAIN_MS = 3000

export const hasOwnSite = SERVER !== ''

export const onServer = (path: string) => (path.startsWith('/') ? SERVER + path : path)

/** Texts that never change are files of the static site. They come from the same place as the server's own. */
export const prepared = (file: string, path: string) => (hasOwnSite ? `/prepared/${file}.json` : path)

export function socketAddress(path: string) {
  const home = SERVER || `${location.protocol}//${location.host}`
  return home.replace(/^http/, 'ws') + path
}

// The page of the static site opens at once. The server may need a minute.
let awake = !hasOwnSite
const listeners = new Set<() => void>()

async function wake() {
  while (!awake) {
    awake = await fetch(onServer('/api/health'), { cache: 'no-store', signal: AbortSignal.timeout(60_000) }).then((reply) => reply.ok, () => false)
    if (!awake) await new Promise((done) => setTimeout(done, TRY_AGAIN_MS))
  }
  listeners.forEach((listener) => listener())
}

const waking = awake ? Promise.resolve() : wake()

export const serverAwake = () => waking

export const useServerAwake = () => useSyncExternalStore((listener) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}, () => awake)
