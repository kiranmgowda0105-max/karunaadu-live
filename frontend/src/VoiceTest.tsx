import { useEffect, useState } from 'react'
import { onServer } from './server.ts'
import TalkRoom from './TalkRoom.tsx'

type Health = { status: string; sarvamKeyLoaded: boolean }

export default function VoiceTest() {
  const [health, setHealth] = useState<Health | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetch(onServer('/api/health'))
      .then((res) => {
        if (!res.ok) throw new Error(`Health check returned ${res.status}`)
        return res.json() as Promise<Health>
      })
      .then(setHealth)
      .catch(() => setFailed(true))
  }, [])

  const backend = failed ? 'not reachable' : health ? 'connected' : 'checking...'
  const key = health ? (health.sarvamKeyLoaded ? 'loaded' : 'missing') : 'unknown'

  return (
    <main>
      <h1>Karunaadu Live: voice test</h1>
      <p>Backend: {backend}</p>
      <p>Sarvam key: {key}</p>
      <TalkRoom />
    </main>
  )
}
