import { useEffect } from 'react'
import type { Rewards } from '../../live/messages.ts'
import type { Language } from '../../text/languages.ts'
import { serverAwake } from '../../server.ts'
import { useText } from '../../text/text.ts'
import { loadRecallPoints, useRecallPoints } from './recall.ts'

/** Kannada points for learning and Guru points for teaching. Both numbers come from the server. */
export default function Points({ rewards, language }: { rewards: Rewards; language: Language }) {
  const t = useText()
  const alone = useRecallPoints()
  useEffect(() => void serverAwake().then(loadRecallPoints), [])
  const kannada = alone + (rewards.kannada ?? 0)
  const guru = rewards.guru ?? 0
  const local = language === 'kn-IN'
  return (
    <p className="points" role="status">
      {/* A new key plays the little jump again whenever the number changes. */}
      {(!local || kannada > 0) && <span key={`k${kannada}`}>⭐ {t('kannadaPoints', { count: kannada })}</span>}
      {(local || guru > 0) && <span key={`g${guru}`} data-guru>🎓 {t('guruPoints', { count: guru })}</span>}
    </p>
  )
}
