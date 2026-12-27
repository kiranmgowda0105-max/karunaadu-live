import { useState, type FormEvent } from 'react'
import { LANGUAGES, type JoinDetails, type Language } from './messages.ts'

const STORED = 'karunaadu-join'

function lastDetails(): JoinDetails {
  const start: JoinDetails = { name: '', language: 'kn-IN', room: 'bengaluru', look: 0 }
  try {
    Object.assign(start, JSON.parse(localStorage.getItem(STORED) ?? '{}'))
  } catch {
    // Nothing saved yet, or storage is turned off.
  }
  // A link like ?room=team7 fills in the room for a friend.
  const room = new URLSearchParams(location.search).get('room')
  return room ? { ...start, room } : start
}

type Props = {
  joining: boolean
  problem: string
  onJoin: (details: JoinDetails) => void
  onAlone: () => void
  onVoiceTest: () => void
}

/** The first tap here also unlocks sound and asks for the mic, because phones demand a tap for both. */
export default function JoinScreen({ joining, problem, onJoin, onAlone, onVoiceTest }: Props) {
  const [details, setDetails] = useState(lastDetails)
  const change = (part: Partial<JoinDetails>) => setDetails({ ...details, ...part })

  function submit(event: FormEvent) {
    event.preventDefault()
    const clean = { ...details, name: details.name.trim(), room: details.room.trim().toLowerCase() }
    try {
      localStorage.setItem(STORED, JSON.stringify(clean))
    } catch {
      // It will simply not be remembered.
    }
    onJoin(clean)
  }

  return (
    <div className="join">
      <form className="join-card" onSubmit={submit}>
        <h1>
          <span lang="kn">ಕರುನಾಡು</span> Karunaadu Live
        </h1>
        <p>Walk up to someone in Bengaluru and talk. Each of you hears your own language.</p>
        {problem && <p role="alert">{problem}</p>}
        <label>
          Your name
          <input value={details.name} onChange={(e) => change({ name: e.target.value })} maxLength={20} autoComplete="off" required />
        </label>
        <fieldset>
          <legend>I speak</legend>
          {Object.entries(LANGUAGES).map(([code, label]) => (
            <label key={code} className="join-choice">
              <input
                type="radio"
                name="language"
                checked={details.language === code}
                onChange={() => change({ language: code as Language })}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label>
          Room code
          <input
            value={details.room}
            onChange={(e) => change({ room: e.target.value })}
            pattern="[A-Za-z0-9\-]{1,30}"
            title="1-30 letters, numbers or dashes"
            maxLength={30}
            autoCapitalize="none"
            autoComplete="off"
            required
          />
        </label>
        <button className="join-go" disabled={joining}>
          {joining ? 'Joining...' : 'Enter Bengaluru'}
        </button>
        <small>
          When you talk, your voice is sent to Sarvam AI to be translated. We don't save it. Don't share phone numbers
          or addresses.
        </small>
        <div className="join-more">
          <button type="button" onClick={onAlone}>Just look around</button>
          <button type="button" onClick={onVoiceTest}>Voice test page</button>
        </div>
      </form>
    </div>
  )
}
