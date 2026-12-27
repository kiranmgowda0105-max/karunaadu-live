import { useEffect, useRef, useState, type FormEvent } from 'react'

const LANGUAGES = { 'hi-IN': 'Hindi', 'kn-IN': 'Kannada', 'en-IN': 'English' } as const
type Language = keyof typeof LANGUAGES

type ServerMessage =
  | { type: 'joined'; room: string }
  | { type: 'partner'; name: string; language: Language }
  | { type: 'partner-left' }
  | { type: 'text'; from: string; text: string }
  | { type: 'error'; message: string }

type Line = { from: string; text: string }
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
  const socketRef = useRef<WebSocket | null>(null)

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
    socket.onclose = () => {
      if (socketRef.current !== socket) return
      socketRef.current = null
      setStage('out')
      setPartner(null)
      setError('Connection lost. Join again.')
    }
  }

  function leave() {
    const socket = socketRef.current
    socketRef.current = null
    socket?.close()
    setStage('out')
    setPartner(null)
    setError('')
  }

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
              </li>
            ))}
          </ul>
          <form onSubmit={sendText}>
            <label>
              Message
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
