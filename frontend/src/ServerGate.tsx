import { useEffect, useState, type ReactNode } from 'react'
import { onServer, useServerAwake } from './server.ts'
import { loadLanguages } from './text/languages.ts'
import { useText } from './text/text.ts'

const STAY_AWAKE_MS = 10 * 60_000

/**
 * The free server sleeps after 15 quiet minutes and needs about a minute to start.
 * On the static site the game opens at once, with a small message until the server answers.
 * If the server also sends the page, this waits for it, says why, and then opens the game.
 */
export default function ServerGate({ children }: { children: ReactNode }) {
  const t = useText()
  const [ready, setReady] = useState(false)
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    let open = true
    const timer = setTimeout(() => setSlow(true), 2500)
    void (async () => {
      while (open && !(await loadLanguages().then(() => true, () => false))) await new Promise((done) => setTimeout(done, 1500))
      if (open) setReady(true)
    })()
    // Someone who explores alone sends nothing, so tell the server that they are still here.
    const awake = setInterval(() => {
      if (!document.hidden) fetch(onServer('/api/health')).catch(() => {})
    }, STAY_AWAKE_MS)
    return () => {
      open = false
      clearTimeout(timer)
      clearInterval(awake)
    }
  }, [])

  const awake = useServerAwake()
  if (!ready) return <Splash note={slow ? t('waking') : ''} />
  return (
    <>
      {children}
      {!awake && slow && (
        <p className="connecting" role="status">
          <strong>{t('connecting')}</strong> {t('waking')}
        </p>
      )}
    </>
  )
}

export function Splash({ note = '' }: { note?: string }) {
  const t = useText()
  return (
    <div className="splash" role="status">
      <strong lang="kn">ಕರುನಾಡು</strong>
      <span className="splash-bar" />
      <p>{note || t('opening')}</p>
    </div>
  )
}
