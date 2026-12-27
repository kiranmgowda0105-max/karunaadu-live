import { useEffect, useRef } from 'react'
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
  const { micReady, recording, openMic, start, stop } = useRecorder(onClip, onProblem, MAX_TALK_MS)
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

  if (!micReady) return <button type="button" className="talk-hold" onClick={() => void openMic()}>Turn on mic</button>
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
      🎤 {recording ? 'Listening... let go to send' : (wait ?? 'Hold to talk')}
    </button>
  )
}
