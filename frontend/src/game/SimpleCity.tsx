import { useEffect, useState } from 'react'
import { languageName } from '../text/languages.ts'
import { titled, useText } from '../text/text.ts'
import type { Other, Roster } from '../live/roster.ts'
import { loadSituations, type Local, type Situation } from './fun/aiTalk.ts'

/** The AI people of the simple view. situation is an id from situations.json. */
const PEOPLE: Local[] = [
  { id: 'simple-tea', name: 'Manju', job: 'shopkeeper', woman: false, situation: 'tea' },
  { id: 'simple-fruit', name: 'Lakshmi', job: 'shopkeeper', woman: true, situation: 'fruit' },
  { id: 'simple-way', name: 'Ramesh', job: 'neighbour', woman: false, situation: 'way' },
  { id: 'simple-room', name: 'Sharada', job: 'neighbour', woman: true, situation: 'room' },
  { id: 'simple-college', name: 'Kavya', job: 'student', woman: true, situation: 'college' },
  { id: 'simple-office', name: 'Priya', job: 'office worker', woman: true, situation: 'office' },
]

type Props = { roster: Roster; inRoom: boolean; canUse3D: boolean; onAsk: (id: string) => void; onPractise: (local: Local) => void; on3D: () => void }

/** The people of the city as a list, for devices that can't draw 3D. */
export default function SimpleCity({ roster, inRoom, canUse3D, onAsk, onPractise, on3D }: Props) {
  const t = useText()
  const [others, setOthers] = useState<Other[]>([])
  const [situations, setSituations] = useState<Record<string, Situation>>({})

  // The list of players is plain data for the 3D game, so look at it now and then.
  useEffect(() => {
    const look = () => setOthers([...roster.players.values()])
    const timer = setInterval(look, 700)
    return () => clearInterval(timer)
  }, [roster])
  useEffect(() => {
    void loadSituations().then(setSituations).catch(() => {})
  }, [])

  return (
    <div className="simple-city">
      <h1><span lang="kn">ಕರುನಾಡು</span> Karunaadu Live</h1>
      <p>
        {t('simpleNote')} {canUse3D && <button type="button" onClick={on3D}>{t('cityView')}</button>}
      </p>
      {inRoom && (
        <section>
          <h2>{t('meetPeople')}</h2>
          {others.length === 0 && <p>{t('nobodyHere')}</p>}
          {others.map(({ id, name, language, busy, away }) => (
            <article key={id}>
              <p><strong>{name}</strong><span>{languageName(language)}</span></p>
              <button type="button" className="yes" disabled={busy || away} onClick={() => onAsk(id)}>🎤 {t('talkTo', { name })}</button>
            </article>
          ))}
        </section>
      )}
      <section>
        <h2>{t('practise')}</h2>
        {PEOPLE.map((local) => {
          const situation = situations[local.situation]
          return situation && (
            <article key={local.id}>
              <p><strong>{local.name} <b className="ai-mark">AI</b></strong><span>{titled('situations', local.situation, situation).title}</span></p>
              <button type="button" className="yes" onClick={() => onPractise(local)}>{t('start')}</button>
            </article>
          )
        })}
      </section>
    </div>
  )
}
