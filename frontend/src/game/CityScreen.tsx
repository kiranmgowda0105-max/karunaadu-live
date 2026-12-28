import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { FullMap, MiniMap } from './CityMap.tsx'
import { CityGame, type Control, type Saved, type Status } from './cityGame.ts'
import AiTalkPanel from './fun/AiTalkPanel.tsx'
import { meaningOf, sayLine, unlockVoice, useLines } from './fun/lines.ts'
import MissionPanel from './fun/MissionPanel.tsx'
import PhraseBook from './fun/PhraseBook.tsx'
import RideCard from './fun/RideCard.tsx'
import { useMissions } from './fun/useMissions.ts'
import { rememberQuality, startingQuality } from './quality.ts'
import type { VehicleKind } from './driving.ts'
import Joystick from './Joystick.tsx'
import LanguagePicker from '../text/LanguagePicker.tsx'
import { showLanguage, text, useText } from '../text/text.ts'
import { AREAS, type AreaId } from './world/plan.ts'
import { lastDetails, remember } from '../live/joinDetails.ts'
import JoinScreen from '../live/JoinScreen.tsx'
import { LiveSession } from '../live/liveSession.ts'
import type { JoinDetails } from '../live/messages.ts'
import { languageName, type Language } from '../text/languages.ts'
import TalkPanel from '../live/TalkPanel.tsx'
import { micHelp } from '../device/browser.ts'
import { micProblemOf } from '../useRecorder.ts'
import './city.css'
import '../live/live.css'

const CHOICES: { kind: VehicleKind; kannada: string }[] = [
  { kind: 'auto', kannada: 'ಆಟೋ' },
  { kind: 'scooter', kannada: 'ಸ್ಕೂಟರ್' },
  { kind: 'bus', kannada: 'ಬಸ್' },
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

const TAPS = ['pointerdown', 'pointerup', 'click'] as const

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
  } catch (error) {
    const problem = micProblemOf(error)
    session.notify(problem === 'blocked' ? `${text('micBlocked')} ${text(micHelp())}` : text(problem === 'missing' ? 'micMissing' : 'micUnsupported'))
  }
}

export default function CityScreen() {
  const t = useText()
  const [menuOpen, setMenuOpen] = useState(false)
  const live = useSyncExternalStore(session.subscribe, session.snapshot)
  const [alone, setAlone] = useState(false)
  const worldRef = useRef<HTMLDivElement>(null)
  const speedRef = useRef<HTMLSpanElement>(null)
  const gameRef = useRef<CityGame | null>(null)
  const heldRef = useRef(new Set<Control>())
  const dragRef = useRef({ x: 0, y: 0 })
  const [status, setStatus] = useState<Status>({ mode: 'driving', vehicle: 'auto', canSwitch: true, area: 'centre', near: null, lesson: null, ride: null, event: null, mission: null })
  const [quality, setQuality] = useState(startingQuality)
  const [muted, setMuted] = useState(false)
  const savedRef = useRef<Saved | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [phrasesOpen, setPhrasesOpen] = useState(false)
  const getPlayer = useCallback(() => gameRef.current?.place ?? null, [])
  const getRoute = useCallback(() => {
    const game = gameRef.current
    return game ? (game.mission.actor ? game.mission.route : game.ride.route) : []
  }, [])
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
    const wakeSound = () => {
      gameRef.current?.sound.wake()
      unlockVoice()
    }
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
    // iPhones count lifting the finger as the tap, other browsers pressing it.
    for (const tap of TAPS) window.addEventListener(tap, wakeSound)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', releaseAll)
      for (const tap of TAPS) window.removeEventListener(tap, wakeSound)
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

  const missions = useMissions(gameRef, quality, status, book, talking)

  useEffect(() => {
    if (live.stage === 'in') gameRef.current?.lineUp()
  }, [live.stage])

  useEffect(() => showLanguage(language), [language])

  function changeLanguage(next: Language) {
    setLanguage(next)
    remember({ ...lastDetails(), language: next })
    session.changeLanguage(next)
  }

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
      <div className="city-vehicles" role="group" aria-label={t('menu')}>
        <button type="button" aria-expanded={menuOpen} onClick={(e) => { setMenuOpen(!menuOpen); e.currentTarget.blur() }}>☰ {t('menu')}</button>
        {!walking && CHOICES.map(({ kind, kannada }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={status.vehicle === kind}
            onClick={(e) => {
              gameRef.current?.setVehicle(kind)
              e.currentTarget.blur() // Otherwise Space would press this button instead of braking.
            }}
          >
            <span lang="kn">{kannada}</span> {t(kind)}
          </button>
        ))}
        {(live.stage === 'in' || alone) && (
          <button type="button" className="mode-switch" onClick={(e) => { setPhrasesOpen(false); setMenuOpen(false); missions.toggle(); e.currentTarget.blur() }}>
            {missions.open ? `🧭 ${t('freeRoam')}` : `🎯 ${t('missions')}`}
          </button>
        )}
        {menuOpen && (
          <div className="city-menu">
            <label>{t('language')}<LanguagePicker value={language} onPick={changeLanguage} /></label>
            <button type="button" onClick={() => { setPhrasesOpen(true); setMenuOpen(false) }}>{t('myKannada')}</button>
            <button type="button" onClick={() => { gameRef.current?.backToStart(); setMenuOpen(false) }}>{t('backToStart')}</button>
            <button type="button" aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? t('soundOff') : t('soundOn')}</button>
            <button
              type="button"
              onClick={() => {
                const next = quality === 'high' ? 'low' : 'high'
                rememberQuality(next)
                setQuality(next)
              }}
            >
              {quality === 'high' ? t('qualityHigh') : t('qualityLow')}
            </button>
          </div>
        )}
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
          title={asking ? t('whereRide') : t('whereTo')}
          onClose={() => setMapOpen(false)}
          onJump={chooseArea}
        />
      )}
      <p className="city-speed" hidden={walking}>
        <span ref={speedRef}>0</span> km/h
      </p>
      <p className="city-help">
        {talking || missions.talking
          ? t('helpTalk')
          : walking
          ? t('helpWalk')
          : t('helpDrive')}
      </p>
      {live.stage === 'in' ? (
        <p className="room-info">
          <span>{live.online ? <><span className="room-name">{live.room} · </span><span className="room-people">{t('peopleHere', { count: live.people })}</span><span className="room-count" aria-hidden="true">👤 {live.people}</span></> : t('reconnecting')}</span>
          <button type="button" onClick={() => session.leaveRoom()}>{t('exit')}</button>
        </p>
      ) : alone ? (
        <p className="room-info">
          <button type="button" onClick={() => setAlone(false)}>{t('meetPeople')}</button>
        </p>
      ) : (
        <JoinScreen
          joining={live.stage === 'joining'}
          problem={live.notice}
          onJoin={join}
          onAlone={() => setAlone(true)}
          onLook={(look) => gameRef.current?.setLook(look)}
        />
      )}
      {event && book && (
        // A new key plays the message again for each event.
        <p key={event} className="event-news" role="status">
          <strong lang="kn">{book.lines[`event-${event}`].kannada}</strong>
          <span>{book.lines[`event-${event}`].say} · {meaningOf(book.lines[`event-${event}`])}{event === 'cow' && !walking ? `. ${t('useHorn')}` : ''}</span>
          <button type="button" aria-label="Listen" onClick={(e) => { void sayLine(`event-${event}`); e.currentTarget.blur() }}>🔊</button>
        </p>
      )}
      {missions.open && !phrasesOpen && !live.partner && <MissionPanel missions={missions} status={status} />}
      {phrasesOpen && book && !lesson && !live.partner && (
        <PhraseBook book={book} onClose={() => setPhrasesOpen(false)} />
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
        <RideCard ride={ride} wrong={wrong} book={book} onMap={() => setMapOpen(true)} onCancel={() => gameRef.current?.ride.cancel()} />
      )}
      {live.notice && <p className="live-notice" role="status">{live.notice}</p>}
      {live.request && (
        <div className="talk-request" role="alertdialog" aria-label="Talk request">
          {live.request.iAsked ? (
            <>
              {t('askingThem', { name: live.request.person.name })}
              <div>
                <button type="button" onClick={() => session.end()}>{t('cancel')}</button>
              </div>
            </>
          ) : (
            <>
              {t('wantsToTalk', { name: live.request.person.name, language: languageName(live.request.person.language) })}
              <div>
                <button type="button" className="yes" onClick={() => session.answer(true)}>{t('accept')}</button>
                <button type="button" onClick={() => session.answer(false)}>{t('decline')}</button>
              </div>
            </>
          )}
        </div>
      )}
      {live.partner && <TalkPanel key={live.partner.id} session={session} state={live} partner={live.partner} />}
      {walking && status.canSwitch && (
        <p className="city-prompt">
          <kbd>F</kbd> {t('getIn')}: {t(status.vehicle)}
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
            {status.canSwitch && switchButton(t('getIn'))}
            {holdButton('run', t('run'), t('run'))}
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
              {t('horn')}
            </button>
            {status.canSwitch && switchButton(t('getOut'))}
            {holdButton('back', t('brake'), t('brake'))}
            {holdButton('go', t('go'), t('go'))}
          </div>
        </>
      )}
    </div>
  )
}
