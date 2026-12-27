import { useEffect, useRef, useState, type FormEvent } from 'react'
import HoldToTalk from './HoldToTalk.tsx'
import type { LiveSession, LiveState, Person } from './liveSession.ts'
import { LANGUAGES } from './messages.ts'

/** Shown while two people are connected. The game keeps running behind it. */
export default function TalkPanel({ session, state, partner }: { session: LiveSession; state: LiveState; partner: Person }) {
  const [draft, setDraft] = useState('')
  const [asking, setAsking] = useState<'block' | 'report' | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [state.lines])

  function sendText(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (text && !state.sending && session.say(text)) setDraft('')
  }

  const wait = state.sending ? 'translating...' : state.online ? null : 'Reconnecting...'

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
      <HoldToTalk wait={wait} onClip={(clip) => void session.sendClip(clip)} onProblem={(message) => session.notify(message)} />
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
