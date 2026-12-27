import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRecorder } from '../useRecorder.ts'
import type { LiveSession, LiveState, Person } from './liveSession.ts'
import { LANGUAGES } from './messages.ts'

const MAX_TALK_MS = 15_000

/** Shown while two people are connected. The game keeps running behind it. */
export default function TalkPanel({ session, state, partner }: { session: LiveSession; state: LiveState; partner: Person }) {
  const [draft, setDraft] = useState('')
  const [asking, setAsking] = useState<'block' | 'report' | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const { micReady, recording, openMic, start, stop } = useRecorder(
    (clip) => void session.sendClip(clip),
    (message) => session.notify(message),
    MAX_TALK_MS,
  )
  const canTalk = micReady && state.online && !state.sending

  // The mic is on only during a talk. Permission was already given on the join screen.
  useEffect(() => void openMic(), [openMic])

  // V works like holding the button. canTalk changes often, so the keys look it up when pressed.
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

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [state.lines])

  function sendText(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (text && !state.sending && session.say(text)) setDraft('')
  }

  const label = recording ? 'Listening... let go to send' : state.sending ? 'translating...' : !state.online ? 'Reconnecting...' : 'Hold to talk'

  return (
    <section className="talk-panel" aria-label={`Talking with ${partner.name}`}>
      <header>
        <strong>{partner.name}</strong> <span>{LANGUAGES[partner.language]}</span>
        <button type="button" onClick={() => setAsking('block')}>Block</button>
        <button type="button" onClick={() => setAsking('report')}>Report</button>
        <button type="button" className="talk-leave" onClick={() => session.end()}>Leave</button>
      </header>
      {asking && (
        <p className="talk-confirm">
          {asking === 'block' ? `Block ${partner.name}?` : `Report and block ${partner.name}?`}
          <button type="button" onClick={() => session.block(partner.id, asking === 'report')}>Yes</button>
          <button type="button" onClick={() => setAsking(null)}>No</button>
        </p>
      )}
      <ul ref={listRef} aria-live="polite">
        {state.lines.map((line) => (
          <li key={line.id} className={line.mine ? 'mine' : undefined}>
            <span>{line.mine ? line.original : (line.translated ?? line.original)}</span>
            {line.translated && <small>{line.mine ? line.translated : line.original}</small>}
            {(line.voice || line.spoken) && (
              <span className="talk-replay">
                {line.voice && <button type="button" onClick={() => session.replay(line.voice!)}>▶ Real voice</button>}
                {line.spoken && <button type="button" onClick={() => session.replay(line.spoken!)}>▶ Translation</button>}
              </span>
            )}
          </li>
        ))}
      </ul>
      {micReady ? (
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
          🎤 {label}
        </button>
      ) : (
        <button type="button" className="talk-hold" onClick={() => void openMic()}>Turn on mic</button>
      )}
      <form onSubmit={sendText}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={300}
          placeholder="Or type here"
          aria-label="Type a message"
          enterKeyHint="send"
        />
        <button disabled={state.sending || !state.online}>Send</button>
      </form>
    </section>
  )
}
