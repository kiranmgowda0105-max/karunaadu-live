import { useState, type FormEvent } from 'react'
import { PLAYER_LOOKS } from '../game/people/looks.ts'
import InAppNote from '../device/InAppNote.tsx'
import { useText } from '../text/text.ts'
import { lastDetails, remember } from './joinDetails.ts'
import { LANGUAGES, type JoinDetails, type Language } from './messages.ts'

type Props = {
  joining: boolean
  problem: string
  onJoin: (details: JoinDetails) => void
  onAlone: () => void
  /** Shows the chosen character in the city behind the card. */
  onLook: (look: number) => void
}

/** The first tap here also unlocks sound and asks for the mic, because phones demand a tap for both. */
export default function JoinScreen({ joining, problem, onJoin, onAlone, onLook }: Props) {
  const t = useText()
  const [details, setDetails] = useState(lastDetails)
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
        <p>{t('intro')}</p>
        <InAppNote />
        {problem && <p role="alert">{problem}</p>}
        <label>
          {t('yourName')}
          <input value={details.name} onChange={(e) => change({ name: e.target.value })} maxLength={20} autoComplete="off" required />
        </label>
        <fieldset>
          <legend>{t('iSpeak')}</legend>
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
          <legend>{t('myCharacter')}</legend>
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
              <img src={`/models/portrait-${look}.webp`} alt="" width={75} height={130} />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
        <label>
          {t('roomCode')}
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
          <small>{t('roomHelp')}</small>
        </label>
        <button className="join-go" disabled={joining}>
          {joining ? t('joining') : t('enter')}
        </button>
        <small>
          {t('privacy')}
        </small>
        <div className="join-more">
          <button type="button" onClick={onAlone}>{t('lookAround')}</button>
        </div>
      </form>
    </div>
  )
}
