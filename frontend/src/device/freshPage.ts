import { useEffect, useState } from 'react'

// Browsers can open a reopened tab from their own saved copy, and a tab that stays open for days never
// asks the server for anything new. So the page itself checks whether it is still the latest one.

const CHECK_EVERY_MS = 5 * 60_000
const KEY = 'karunaadu-updated'

/** The name of the main code file in a page. It changes with every version. */
export function codeOf(html: string) {
  return /\/assets\/index-[\w-]+\.js/.exec(html)?.[0] ?? null
}

/** The version that is running now. There is none while developing. */
function running() {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')
  return script && codeOf(script.src)
}

/**
 * The first versions let browsers keep the page for years, and such a copy opens without asking the server.
 * 'reload' also throws that copy away, so one visit through any fresh link repairs the plain address.
 */
async function latest() {
  const reply = await fetch('/', { cache: 'reload' })
  return reply.ok ? codeOf(await reply.text()) : null
}

/**
 * Is a newer version waiting? On the start screen it opens by itself.
 * During a game nobody should lose their place, so then the player chooses when.
 */
export function useNewVersion(playing: boolean) {
  const [found, setFound] = useState<string | null>(null)

  useEffect(() => {
    const now = running()
    if (!now) return
    const check = () => {
      if (!document.hidden) latest().then((code) => setFound(code && code !== now ? code : null), () => {}) // No network: try again later.
    }
    check()
    const timer = setInterval(check, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  useEffect(() => {
    if (!found || playing || document.activeElement instanceof HTMLInputElement) return
    // Only once for each version, so a strange browser can't reload forever.
    try {
      if (sessionStorage.getItem(KEY) === found) return
      sessionStorage.setItem(KEY, found)
    } catch {
      return // Without storage we can't count, so the button does it.
    }
    location.reload()
  }, [found, playing])

  return found !== null
}
