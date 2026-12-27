import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { FullMap, MiniMap } from './CityMap.tsx'
import { CityGame, type Control, type Saved, type Status } from './cityGame.ts'
import AiTalkPanel from './fun/AiTalkPanel.tsx'
import { meaningOf, sayLine, useLines } from './fun/lines.ts'
import PhraseBook from './fun/PhraseBook.tsx'
import RideCard from './fun/RideCard.tsx'
import { rememberQuality, startingQuality } from './quality.ts'
import type { VehicleKind } from './driving.ts'
import Joystick from './Joystick.tsx'
import { AREAS, type AreaId } from './world/plan.ts'
import { lastDetails } from '../live/joinDetails.ts'
import JoinScreen from '../live/JoinScreen.tsx'
import { LiveSession } from '../live/liveSession.ts'
import { LANGUAGES, type JoinDetails } from '../live/messages.ts'
import TalkPanel from '../live/TalkPanel.tsx'
import './city.css'
import '../live/live.css'

const CHOICES: { kind: VehicleKind; kannada: string; english: string }[] = [
  { kind: 'auto', kannada: 'ಆಟೋ', english: 'Auto' },
  { kind: 'scooter', kannada: 'ಸ್ಕೂಟರ್', english: 'Scooter' },
  { kind: 'bus', kannada: 'ಬಸ್', english: 'Bus' },
]

const KEYS: Record<string, Control> = {
  KeyW: 'go',
  ArrowUp: 'go',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'stop',
  ShiftLeft: 'run',
  ShiftRight: 'run',
}

/** Very old devices, or browsers with graphics turned off, can't draw 3D. */
function canShow3D() {
  const test = document.createElement('canvas').getContext('webgl2')
  test?.getExtension('WEBGL_lose_context')?.loseContext()
  return test !== null
}

// One for the whole page, so it survives changing the quality or opening the voice test.
const session = new LiveSession()

/** Asks for the mic during the first tap, then turns it off again until a talk starts. */
async function askForMic() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((track) => track.stop())
  } catch {
    session.notify('Without the mic you can still type. Allow it in the browser to talk.')
  }
}

export default function CityScreen({ onVoiceTest }: { onVoiceTest: () => void }) {
  const live = useSyncExternalStore(session.subscribe, session.snapshot)
  const [alone, setAlone] = useState(false)
  const worldRef = useRef<HTMLDivElement>(null)
  const speedRef = useRef<HTMLSpanElement>(null)
  const gameRef = useRef<CityGame | null>(null)
  const heldRef = useRef(new Set<Control>())
  const dragRef = useRef({ x: 0, y: 0 })
  const [status, setStatus] = useState<Status>({ mode: 'driving', vehicle: 'auto', canSwitch: true, area: 'centre', near: null, lesson: null, ride: null, event: null })
  const [quality, setQuality] = useState(startingQuality)
  const [muted, setMuted] = useState(false)
  const savedRef = useRef<Saved | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [phrasesOpen, setPhrasesOpen] = useState(false)
  const getPlayer = useCallback(() => gameRef.current?.place ?? null, [])
  const getRoute = useCallback(() => gameRef.current?.ride.route ?? [], [])
  const book = useLines()
  const [misses, setMisses] = useState({ trip: '', count: 0 })
  const [language, setLanguage] = useState(() => lastDetails().language)
  const { lesson, ride, event } = status
  // Wrong answers belong to one passenger. A new passenger starts with none.
  const trip = ride ? `${ride.name} ${ride.to}` : ''
  const wrong = misses.trip === trip ? misses.count : 0
  const asking = ride?.stage === 'asking'
  const area = AREAS.find(({ id }) => id === status.area)!
  const [supported] = useState(canShow3D)

  function hold(control: Control, down: boolean) {
    const held = heldRef.current
    if (down) held.add(control)
    else held.delete(control)
    gameRef.current?.press(held)
  }

  // The buttons change when you get in or out, so let go of everything that was held.
  useEffect(() => {
    heldRef.current.clear()
    gameRef.current?.press(heldRef.current)
  }, [status.mode])

  useEffect(() => {
    if (!worldRef.current) return
    // Speed changes 60 times a second, so write it straight to the page instead of re-drawing React.
    gameRef.current = new CityGame(worldRef.current, quality, savedRef.current, session.roster, (kmh) => {
      if (speedRef.current) speedRef.current.textContent = String(kmh)
    }, setStatus, (id) => session.ask(id))
    gameRef.current.setLook(lastDetails().look)
    session.follow(() => gameRef.current?.player ?? null)
    const wakeSound = () => gameRef.current?.sound.wake()
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return // Typing, not driving.
      wakeSound()
      if (event.code === 'KeyH' && event.type === 'keydown' && !event.repeat) gameRef.current?.horn()
      if (event.code === 'KeyE' && event.type === 'keydown' && !event.repeat) gameRef.current?.askNearest()
      if (event.code === 'KeyF' && event.type === 'keydown' && !event.repeat) gameRef.current?.switchMode()
      if (event.code === 'KeyM' && event.type === 'keydown' && !event.repeat) setMapOpen((open) => !open)
      if (event.code === 'Escape') setMapOpen(false)
      if (event.code === 'KeyR' && event.type === 'keydown' && !event.ctrlKey) gameRef.current?.backToStart()
      const control = KEYS[event.code]
      if (!control || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      hold(control, event.type === 'keydown')
    }
    // Letting go outside the window is never reported, so release everything.
    const releaseAll = () => [...heldRef.current].forEach((control) => hold(control, false))
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', releaseAll)
    window.addEventListener('pointerdown', wakeSound)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', releaseAll)
      window.removeEventListener('pointerdown', wakeSound)
      // Changing the quality builds a new game, which carries on from the same place.
      savedRef.current = gameRef.current?.save() ?? null
      gameRef.current?.dispose()
      gameRef.current = null
    }
  }, [quality])

  useEffect(() => {
    gameRef.current?.sound.setMuted(muted)
  }, [muted, quality])

  const talkingTo = live.partner?.id ?? null
  const talking = talkingTo !== null
  useEffect(() => {
    gameRef.current?.setTalk(talkingTo)
  }, [talkingTo, quality])

  useEffect(() => {
    if (live.stage === 'in') gameRef.current?.lineUp(session.number)
  }, [live.stage])

  function join(details: JoinDetails) {
    setLanguage(details.language)
    session.join(details)
    void askForMic()
  }

  /** On the map: tell the passenger's place, or jump there. */
  function chooseArea(id: AreaId) {
    const game = gameRef.current
    if (ride?.stage === 'asking') {
      if (!game?.ride.choose(id)) setMisses({ trip, count: wrong + 1 })
    } else {
      game?.jumpTo(id)
    }
    setMapOpen(false)
  }

  const walking = status.mode === 'walking'
  const vehicleName = CHOICES.find(({ kind }) => kind === status.vehicle)!.english.toLowerCase()

  const holdButton = (control: Control, label: string, name: string) => (
    <button
      type="button"
      className={`pad pad-${control}`}
      aria-label={name}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        hold(control, true)
      }}
      onPointerUp={() => hold(control, false)}
      onPointerCancel={() => hold(control, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  )

  const switchButton = (label: string) => (
    <button type="button" className="pad pad-switch" onClick={() => gameRef.current?.switchMode()}>
      {label}
    </button>
  )

  if (!supported) {
    return (
      <p className="city-problem">
        This device could not show the 3D city. Try another browser, or turn on hardware acceleration.
      </p>
    )
  }

  return (
    <div className="city">
      <div
        ref={worldRef}
        className="city-world"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          dragRef.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          gameRef.current?.look(e.clientX - dragRef.current.x, e.clientY - dragRef.current.y)
          dragRef.current = { x: e.clientX, y: e.clientY }
        }}
      />
      <div className="city-vehicles" role="group" aria-label="Choose a vehicle">
        {!walking && CHOICES.map(({ kind, kannada, english }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={status.vehicle === kind}
            onClick={(e) => {
              gameRef.current?.setVehicle(kind)
              e.currentTarget.blur() // Otherwise Space would press this button instead of braking.
            }}
          >
            <span lang="kn">{kannada}</span> {english}
          </button>
        ))}
        <button type="button" onClick={(e) => { gameRef.current?.backToStart(); e.currentTarget.blur() }}>
          Back to start
        </button>
        <button type="button" aria-pressed={phrasesOpen} onClick={(e) => { setPhrasesOpen(!phrasesOpen); e.currentTarget.blur() }}>
          My Kannada
        </button>
        <button
          type="button"
          aria-pressed={muted}
          onClick={(e) => {
            setMuted(!muted)
            e.currentTarget.blur()
          }}
        >
          {muted ? 'Sound off' : 'Sound on'}
        </button>
        <button
          type="button"
          onClick={(e) => {
            const next = quality === 'high' ? 'low' : 'high'
            rememberQuality(next)
            setQuality(next)
            e.currentTarget.blur()
          }}
        >
          Quality: {quality === 'high' ? 'High' : 'Low'}
        </button>
      </div>
      {/* A new key restarts the animation each time you enter another area. */}
      <p key={area.id} className="city-area" aria-live="polite">
        <strong lang="kn">{area.kannada}</strong>
        <span>{area.english}</span>
      </p>
      <p className="map-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </p>
      <MiniMap getPlayer={getPlayer} getRoute={getRoute} onOpen={() => setMapOpen(true)} />
      {mapOpen && (
        <FullMap
          getPlayer={getPlayer}
          getRoute={getRoute}
          title={asking ? 'Where does your passenger want to go?' : 'Where do you want to go?'}
          onClose={() => setMapOpen(false)}
          onJump={chooseArea}
        />
      )}
      <p className="city-speed" hidden={walking}>
        <span ref={speedRef}>0</span> km/h
      </p>
      <p className="city-help">
        {talking
          ? 'Hold V to talk. You can keep moving.'
          : walking
          ? 'W A S D to walk, Shift to run, E to talk, drag to look around, M for the map'
          : 'W A S D or arrows to drive, Space for the handbrake, H for the horn, F to get out, M for the map'}
      </p>
      {live.stage === 'in' ? (
        <p className="room-info">
          <span>{live.online ? <><span className="room-name">Room {live.room} · </span>{live.people} here</> : 'Reconnecting...'}</span>
          <button type="button" onClick={() => session.leaveRoom()}>Exit</button>
        </p>
      ) : alone ? (
        <p className="room-info">
          <button type="button" onClick={() => setAlone(false)}>Meet people</button>
        </p>
      ) : (
        <JoinScreen
          joining={live.stage === 'joining'}
          problem={live.notice}
          onJoin={join}
          onAlone={() => setAlone(true)}
          onVoiceTest={onVoiceTest}
          onLook={(look) => gameRef.current?.setLook(look)}
        />
      )}
      {event && book && (
        // A new key plays the message again for each event.
        <p key={event} className="event-news" role="status">
          <strong lang="kn">{book.lines[`event-${event}`].kannada}</strong>
          <span>{book.lines[`event-${event}`].say} · {meaningOf(book.lines[`event-${event}`], language)}{event === 'cow' && !walking ? '. Use the horn.' : ''}</span>
          <button type="button" aria-label="Listen" onClick={(e) => { void sayLine(`event-${event}`); e.currentTarget.blur() }}>🔊</button>
        </p>
      )}
      {phrasesOpen && book && !lesson && !live.partner && (
        <PhraseBook book={book} language={language} onClose={() => setPhrasesOpen(false)} />
      )}
      {lesson && !live.partner && (
        <AiTalkPanel
          key={lesson.id}
          local={lesson}
          language={language}
          shop={lesson.job === 'shopkeeper'}
          onSay={(line) => gameRef.current?.sayAbove(line)}
          onClose={() => gameRef.current?.endLesson()}
        />
      )}
      {ride && book && !live.partner && ride.stage !== 'waiting' && ride.stage !== 'close' && (
        <RideCard ride={ride} wrong={wrong} book={book} language={language} onMap={() => setMapOpen(true)} onCancel={() => gameRef.current?.ride.cancel()} />
      )}
      {live.notice && <p className="live-notice" role="status">{live.notice}</p>}
      {live.request && (
        <div className="talk-request" role="alertdialog" aria-label="Talk request">
          {live.request.iAsked ? (
            <>
              Asking {live.request.person.name}...
              <div>
                <button type="button" onClick={() => session.end()}>Cancel</button>
              </div>
            </>
          ) : (
            <>
              <strong>{live.request.person.name}</strong> speaks {LANGUAGES[live.request.person.language]} and wants to talk
              <div>
                <button type="button" className="yes" onClick={() => session.answer(true)}>Accept</button>
                <button type="button" onClick={() => session.answer(false)}>Decline</button>
              </div>
            </>
          )}
        </div>
      )}
      {live.partner && <TalkPanel key={live.partner.id} session={session} state={live} partner={live.partner} />}
      {walking && status.canSwitch && (
        <p className="city-prompt">
          <kbd>F</kbd> Get in the {vehicleName}
        </p>
      )}
      {walking ? (
        <>
          <div className="city-pads city-pads-steer">
            <Joystick
              onMove={(right, forward) => gameRef.current?.setWalk(right, forward)}
            />
          </div>
          <div className="city-pads city-pads-pedals">
            {status.canSwitch && switchButton('Get in')}
            {holdButton('run', 'Run', 'Run')}
          </div>
        </>
      ) : (
        <>
          <div className="city-pads city-pads-steer">
            {holdButton('left', '◀', 'Steer left')}
            {holdButton('right', '▶', 'Steer right')}
          </div>
          <div className="city-pads city-pads-pedals">
            <button type="button" className="pad pad-horn" onPointerDown={() => gameRef.current?.horn()}>
              Horn
            </button>
            {status.canSwitch && switchButton('Get out')}
            {holdButton('back', 'Brake', 'Brake or reverse')}
            {holdButton('go', 'Go', 'Go')}
          </div>
        </>
      )}
    </div>
  )
}
