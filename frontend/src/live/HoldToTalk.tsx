import { useEffect, useRef } from 'react'
import { micHelp } from '../device/browser.ts'
import { useText } from '../text/text.ts'
import { useRecorder } from '../useRecorder.ts'

const MAX_TALK_MS = 15_000

type Props = {
  /** Shown while the last message is on its way, or why talking is not possible now. */
  wait: string | null
  onClip: (clip: Blob) => void
  onProblem: (message: string) => void
}

/** The green button. The V key works like holding it. The mic is on only while this is on the screen. */
export default function HoldToTalk({ wait, onClip, onProblem }: Props) {
  const t = useText()
  const { micReady, micProblem, recording, openMic, start, stop } = useRecorder(onClip, onProblem, MAX_TALK_MS)
  const canTalk = micReady && !wait

  useEffect(() => void openMic(), [openMic])

  // canTalk changes often, so the keys look it up when pressed.
  const canTalkRef = useRef(canTalk)
  useEffect(() => {
    canTalkRef.current = canTalk
  }, [canTalk])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'KeyV' || event.repeat || event.target instanceof HTMLInputElement) return
      if (event.type === 'keyup') stop()
      else if (canTalkRef.current) start()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', stop)
    }
  }, [start, stop])

  if (!micReady) {
    return (
      <div className="mic-off">
        {micProblem === 'blocked' && <p>{t('micBlocked')} {t(micHelp())}</p>}
        {micProblem === 'missing' && <p>{t('micMissing')}</p>}
        {micProblem === 'unsupported' && <p>{t('micUnsupported')}</p>}
        <button type="button" className="talk-hold" onClick={() => void openMic()}>{t('turnOnMic')}</button>
      </div>
    )
  }
  return (
    <button
      type="button"
      className="talk-hold"
      aria-pressed={recording}
      disabled={!canTalk && !recording}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        start()
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      🎤 {recording ? t('listening') : (wait ?? t('holdToTalk'))}
    </button>
  )
}
