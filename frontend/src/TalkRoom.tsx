import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { usePlayer } from './usePlayer.ts'
import { useRecorder } from './useRecorder.ts'

const LANGUAGES = { 'hi-IN': 'Hindi', 'kn-IN': 'Kannada', 'en-IN': 'English' } as const
type Language = keyof typeof LANGUAGES

// Hosting services close connections that stay silent, so say something now and then.
const PING_MS = 25_000

type ServerMessage =
  | { type: 'joined'; room: string }
  | { type: 'partner'; name: string; language: Language }
  | { type: 'partner-left' }
  | { type: 'text'; from: string; text: string }
  | { type: 'partner-translating' }
  | { type: 'partner-idle' }
  | {
      type: 'voice'
      from: string
      language: Language
      original: string
      translated: string
      realVoice: string
      translatedVoice?: string
    }
  | { type: 'voice-sent'; original: string; translated: string }
  | { type: 'voice-failed'; message: string }
  | { type: 'error'; message: string }

// 'text' is in the reader's own language. 'other' is the same message in their partner's.
type Line = { from: string; text: string; other?: string; realVoice?: string; translatedVoice?: string }
type Partner = { name: string; language: Language }

export default function TalkRoom() {
  const [name, setName] = useState('')
  const [language, setLanguage] = useState<Language>('hi-IN')
  const [room, setRoom] = useState('test')
  const [stage, setStage] = useState<'out' | 'joining' | 'in'>('out')
  const [partner, setPartner] = useState<Partner | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [translating, setTranslating] = useState(false)
  const [partnerTranslating, setPartnerTranslating] = useState(false)
  const socketRef = useRef<WebSocket | null>(null)

  const sendClip = useCallback((clip: Blob) => {
    const socket = socketRef.current
    if (socket?.readyState !== WebSocket.OPEN) return
    setError('')
    setTranslating(true)
    socket.send(clip)
  }, [])

  const player = usePlayer(setError)
  const recorder = useRecorder(sendClip, setError)

  // Close the connection if this page goes away.
  useEffect(() => () => socketRef.current?.close(), [])

  function receive(message: ServerMessage) {
    switch (message.type) {
      case 'joined':
        setStage('in')
        break
      case 'partner':
        setPartner({ name: message.name, language: message.language })
        break
      case 'partner-left':
        setPartner(null)
        setPartnerTranslating(false)
        break
      case 'partner-translating':
        setPartnerTranslating(true)
        break
      case 'partner-idle':
        setPartnerTranslating(false)
        break
      case 'voice': {
        const { realVoice, translatedVoice } = message
        setPartnerTranslating(false)
        setLines((old) => [
          ...old,
          { from: message.from, text: message.translated, other: message.original, realVoice, translatedVoice },
        ])
        // Kannada is what people come here to learn, so they hear the real voice before the meaning.
        if (message.language === 'kn-IN' || !translatedVoice) player.play(realVoice)
        if (translatedVoice) player.play(translatedVoice)
        break
      }
      case 'voice-sent':
        setTranslating(false)
        setLines((old) => [...old, { from: 'You', text: message.original, other: message.translated }])
        break
      case 'voice-failed':
        setTranslating(false)
        setError(message.message)
        break
      case 'text':
        setLines((old) => [...old, { from: message.from, text: message.text }])
        break
      case 'error':
        setError(message.message)
        // An error while joining means we never got in, so show the form again.
        setStage((old) => (old === 'joining' ? 'out' : old))
        break
    }
  }

  /** Turns off the mic and sound, and goes back to the join form. */
  function reset() {
    recorder.closeMic()
    player.stopAll()
    setStage('out')
    setPartner(null)
    setTranslating(false)
    setPartnerTranslating(false)
  }

  function join(event: FormEvent) {
    event.preventDefault()
    setError('')
    setLines([])
    setPartner(null)
    setStage('joining')

    socketRef.current?.close()
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = new WebSocket(`${scheme}://${location.host}/ws/talk`)
    socketRef.current = socket
    socket.onopen = () => socket.send(JSON.stringify({ type: 'join', room, name, language }))
    socket.onmessage = (event) => {
      // Ignore a connection we have already replaced or left.
      if (socketRef.current === socket) receive(JSON.parse(event.data) as ServerMessage)
    }
    const ping = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }))
    }, PING_MS)
    socket.onclose = () => {
      clearInterval(ping)
      if (socketRef.current !== socket) return
      socketRef.current = null
      reset()
      setError('Connection lost. Join again.')
    }
  }

  function leave() {
    const socket = socketRef.current
    socketRef.current = null
    socket?.close()
    reset()
    setError('')
  }

  // Space and Enter work like holding the button, for people using a keyboard.
  function onTalkKey(event: KeyboardEvent, action: () => void) {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    if (!event.repeat) action()
  }

  const talkLabel = recorder.recording ? 'Listening... release to send' : translating ? 'translating...' : 'Hold to talk'

  function sendText(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !partner) return
    socketRef.current?.send(JSON.stringify({ type: 'text', text }))
    setLines((old) => [...old, { from: 'You', text }])
    setDraft('')
    setError('')
  }

  return (
    <section>
      {error && <p role="alert">{error}</p>}

      {stage !== 'in' ? (
        <form onSubmit={join}>
          <label>
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} required />
          </label>
          <label>
            Your language
            <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              {Object.entries(LANGUAGES).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Room
            <input value={room} onChange={(e) => setRoom(e.target.value)} maxLength={30} required />
          </label>
          <button disabled={stage === 'joining'}>{stage === 'joining' ? 'Joining...' : 'Join'}</button>
        </form>
      ) : (
        <>
          <p>
            Room {room}:{' '}
            {partner
              ? `talking with ${partner.name} (${LANGUAGES[partner.language]})`
              : 'waiting for someone to join'}
          </p>
          <ul>
            {lines.map((line, index) => (
              <li key={index}>
                <strong>{line.from}:</strong> {line.text}
                {line.other && line.other !== line.text && <small> ({line.other})</small>}{' '}
                {line.realVoice && (
                  <button type="button" onClick={() => player.play(line.realVoice!)}>
                    Real voice
                  </button>
                )}{' '}
                {line.translatedVoice && (
                  <button type="button" onClick={() => player.play(line.translatedVoice!)}>
                    Translation
                  </button>
                )}
              </li>
            ))}
          </ul>
          {partnerTranslating && partner && <p role="status">{partner.name} spoke, translating...</p>}

          {recorder.micReady ? (
            <button
              type="button"
              className="talk"
              disabled={!partner || translating}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                recorder.start()
              }}
              onPointerUp={recorder.stop}
              onPointerCancel={recorder.stop}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => onTalkKey(e, recorder.start)}
              onKeyUp={(e) => onTalkKey(e, recorder.stop)}
              onBlur={recorder.stop}
            >
              {talkLabel}
            </button>
          ) : (
            <button type="button" className="talk" onClick={recorder.openMic}>
              Turn on mic
            </button>
          )}
          <p>
            <small>
              Your voice is sent to Sarvam AI to be translated. We don't save it. Don't share phone numbers or
              addresses.
            </small>
          </p>

          <form onSubmit={sendText}>
            <label>
              Or type a message (not translated)
              <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} />
            </label>
            <button disabled={!partner}>Send</button>
          </form>
          <button onClick={leave}>Leave</button>
        </>
      )}
    </section>
  )
}
