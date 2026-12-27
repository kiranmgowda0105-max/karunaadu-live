import { useState, type FormEvent } from 'react'
import { PLAYER_LOOKS } from '../game/people/looks.ts'
import { portraits } from '../game/people/portraits.ts'
import { lastDetails, remember } from './joinDetails.ts'
import { LANGUAGES, type JoinDetails, type Language } from './messages.ts'

type Props = {
  joining: boolean
  problem: string
  onJoin: (details: JoinDetails) => void
  onAlone: () => void
  onVoiceTest: () => void
  /** Shows the chosen character in the city behind the card. */
  onLook: (look: number) => void
}

/** The first tap here also unlocks sound and asks for the mic, because phones demand a tap for both. */
export default function JoinScreen({ joining, problem, onJoin, onAlone, onVoiceTest, onLook }: Props) {
  const [details, setDetails] = useState(lastDetails)
  const [pictures] = useState(portraits)
  const change = (part: Partial<JoinDetails>) => setDetails({ ...details, ...part })

  function submit(event: FormEvent) {
    event.preventDefault()
    const clean = { ...details, name: details.name.trim(), room: details.room.trim().toLowerCase() }
    remember(clean)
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
        <fieldset className="join-looks">
          <legend>My character</legend>
          {PLAYER_LOOKS.map(({ name }, look) => (
            <label key={name}>
              <input
                type="radio"
                name="look"
                checked={details.look === look}
                onChange={() => {
                  change({ look })
                  onLook(look)
                }}
              />
              <img src={pictures[look]} alt="" width={75} height={130} />
              <span>{name}</span>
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
