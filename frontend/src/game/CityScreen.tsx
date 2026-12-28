import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { FullMap, MiniMap } from './CityMap.tsx'
import { useNewVersion } from '../device/freshPage.ts'
import { rememberView, startingView, type View } from '../device/graphics.ts'
import type { Control, Saved, Status } from './cityGame.ts'
import type { Game } from './game.ts'
import { SimpleGame } from './simpleGame.ts'
import SimpleCity from './SimpleCity.tsx'
import AiTalkPanel from './fun/AiTalkPanel.tsx'
import { meaningOf, phraseOf, sayLine, unlockVoice, useLines } from './fun/lines.ts'
import MissionPanel from './fun/MissionPanel.tsx'
import LineCard from './fun/LineCard.tsx'
import type { Phrase } from './fun/aiTalk.ts'
import Points from './fun/Points.tsx'
import PhraseBook from './fun/PhraseBook.tsx'
import RideCard from './fun/RideCard.tsx'
import { useMissions } from './fun/useMissions.ts'
import { rememberQuality, startingQuality } from './quality.ts'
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

const KEYS: Record<string, Control> = {
  KeyW: 'go',
  ArrowUp: 'go',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'look-left',
  KeyD: 'right',
  ArrowRight: 'look-right',
  Space: 'stop',
  ShiftLeft: 'run',
  ShiftRight: 'run',
}

const TAPS = ['pointerdown', 'pointerup', 'click'] as const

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
  const newVersion = useNewVersion(live.stage !== 'out' || alone)
  const worldRef = useRef<HTMLDivElement>(null)
  const speedRef = useRef<HTMLSpanElement>(null)
  const gameRef = useRef<Game | null>(null)
  const heldRef = useRef(new Set<Control>())
  const dragRef = useRef({ x: 0, y: 0 })
  const padRef = useRef({ x: 0, y: 0 })
  const [status, setStatus] = useState<Status>({ mode: 'walking', vehicle: 'auto', canSwitch: false, area: 'centre', near: null, lesson: null, ride: null, event: null, scene: null, mission: null })
  const [quality, setQuality] = useState(startingQuality)
  const [{ view, can3D }, setGraphics] = useState(startingView)
  const simple = view === 'simple'
  /** Counts the games built so far. 0 means that the city is still being downloaded. */
  const [built, setBuilt] = useState(0)
  const [muted, setMuted] = useState(false)
  const savedRef = useRef<Saved | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [phrasesOpen, setPhrasesOpen] = useState(false)
  /** What someone said, after the player tapped it. */
  const [tapped, setTapped] = useState<Phrase | null>(null)
  const [testNow, setTestNow] = useState(false)
  const getPlayer = useCallback(() => gameRef.current?.place ?? null, [])
  const getRoute = useCallback(() => {
    const game = gameRef.current
    return game ? (game.mission.actor ? game.mission.route : game.ride.route) : []
  }, [])
  const book = useLines()
  const [misses, setMisses] = useState({ trip: '', count: 0 })
  const [language, setLanguage] = useState(() => lastDetails().language)
  const { lesson, ride, event, scene } = status
  const batting = scene?.runs != null
  // Wrong answers belong to one passenger. A new passenger starts with none.
  const trip = ride ? `${ride.name} ${ride.to}` : ''
  const wrong = misses.trip === trip ? misses.count : 0
  const asking = ride?.stage === 'asking'
  const area = AREAS.find(({ id }) => id === status.area)!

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
    const world = worldRef.current
    if (!world) return
    let open = true
    const begin = (game: Game) => {
      gameRef.current = game
      game.setLook(lastDetails().look)
      setBuilt((count) => count + 1)
    }
    const giveUp = () => {
      // Not remembered, so the next visit tries 3D again.
      if (open) setGraphics((now) => ({ ...now, view: 'simple' }))
    }
    if (simple) begin(new SimpleGame(session.roster, setStatus))
    else {
      // The start screen shows first. The large 3D code comes after it, so nobody waits in front of an empty page.
      void import('./cityGame.ts').then(async ({ CityGame }) => {
        await new Promise((done) => setTimeout(done, 60))
        if (!open) return
        // Speed changes 60 times a second, so write it straight to the page instead of re-drawing React.
        begin(new CityGame(world, quality, savedRef.current, session.roster, {
          onSpeed: (kmh) => {
            if (speedRef.current) speedRef.current.textContent = String(kmh)
          },
          onStatus: setStatus,
          onAsk: (id) => session.ask(id),
          onPhrase: (phrase) => {
            setTestNow(false)
            setTapped(phrase)
          },
          onTrouble: (trouble) => {
            if (trouble === 'broken') giveUp()
            else session.notify(text('slowCity'))
          },
          onTake: (claim) => session.take(claim),
          onPark: (claim) => session.park(claim),
        }))
      }).catch((error: unknown) => {
        console.error('The 3D city could not start.', error)
        giveUp()
      })
    }
    session.follow({
      player: () => gameRef.current?.player ?? null,
      driving: () => gameRef.current?.driving ?? null,
      getOut: () => gameRef.current?.getOut(true),
    })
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
      if (event.code === 'KeyC' && event.type === 'keydown' && !event.repeat && !event.ctrlKey) gameRef.current?.toggleFast()
      if (event.code === 'KeyM' && event.type === 'keydown' && !event.repeat) setMapOpen((open) => !open)
      if (event.code === 'KeyB' && event.type === 'keydown' && !event.repeat) gameRef.current?.toggleBat()
      if (event.code === 'Space' && event.type === 'keydown' && !event.repeat) gameRef.current?.swing()
      if (event.code === 'KeyT' && event.type === 'keydown' && !event.repeat) gameRef.current?.openLastLine()
      if (event.code === 'Escape') {
        setMapOpen(false)
        setTapped(null)
      }
      if (event.code === 'F3' && event.type === 'keydown') {
        event.preventDefault() // The browser would open its search box.
        if (!event.repeat) gameRef.current?.showShapes()
      }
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
      open = false
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', releaseAll)
      for (const tap of TAPS) window.removeEventListener(tap, wakeSound)
      // Changing the quality builds a new game, which carries on from the same place.
      savedRef.current = gameRef.current?.save() ?? savedRef.current
      gameRef.current?.dispose()
      gameRef.current = null
    }
  }, [quality, simple])

  useEffect(() => {
    gameRef.current?.sound.setMuted(muted)
  }, [muted, built])

  const talkingTo = live.partner?.id ?? null
  const talking = talkingTo !== null
  useEffect(() => {
    gameRef.current?.setTalk(talkingTo)
  }, [talkingTo, built])

  const missions = useMissions(gameRef, built, status, book, talking)

  useEffect(() => {
    if (live.stage === 'in') gameRef.current?.lineUp()
  }, [live.stage, built])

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

  function changeView(next: View) {
    rememberView(next)
    setGraphics({ view: next, can3D })
    setMenuOpen(false)
  }

  /** Without 3D nobody walks, so stand next to them, and ask when the server knows it. */
  function askFromList(id: string) {
    if (gameRef.current instanceof SimpleGame) gameRef.current.standNear(id)
    setTimeout(() => session.ask(id), 350)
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
        padRef.current = { x: e.clientX, y: e.clientY }
        hold(control, true)
      }}
      onPointerMove={(e) => {
        // Both thumbs are busy while you run on a phone, so sliding on the Run button looks around too.
        if (control !== 'run' || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        gameRef.current?.look(e.clientX - padRef.current.x, e.clientY - padRef.current.y)
        padRef.current = { x: e.clientX, y: e.clientY }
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

  return (
    <div className={simple ? 'city simple' : 'city'}>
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
      {simple && !live.partner && !missions.open && !lesson && !phrasesOpen && (
        <SimpleCity
          roster={session.roster}
          inRoom={live.stage === 'in'}
          canUse3D={can3D}
          onAsk={askFromList}
          onPractise={(local) => {
            if (gameRef.current instanceof SimpleGame) gameRef.current.startLesson(local)
          }}
          on3D={() => changeView('city')}
        />
      )}
      <div className="city-vehicles" role="group" aria-label={t('menu')}>
        <button type="button" aria-expanded={menuOpen} onClick={(e) => { setMenuOpen(!menuOpen); e.currentTarget.blur() }}>☰ {t('menu')}</button>
        {(live.stage === 'in' || alone) && built > 0 && (
          <button type="button" className="mode-switch" onClick={(e) => { setPhrasesOpen(false); setMenuOpen(false); gameRef.current?.endLesson(); missions.toggle(); e.currentTarget.blur() }}>
            {missions.open ? `🧭 ${t('freeRoam')}` : `🎯 ${t('missions')}`}
          </button>
        )}
        {newVersion && <button type="button" className="mode-switch" onClick={() => location.reload()}>🔄 {t('newVersion')}</button>}
        {menuOpen && (
          <div className="city-menu">
            <label>{t('language')}<LanguagePicker value={language} onPick={changeLanguage} /></label>
            <button type="button" onClick={() => { setPhrasesOpen(true); setMenuOpen(false) }}>{t('myKannada')}</button>
            {!simple && <button type="button" onClick={() => { gameRef.current?.backToStart(); setMenuOpen(false) }}>{t('backToStart')}</button>}
            {can3D && <button type="button" onClick={() => changeView(simple ? 'city' : 'simple')}>{t(simple ? 'cityView' : 'simpleView')}</button>}
            <button type="button" aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? t('soundOff') : t('soundOn')}</button>
            {!simple && <button
              type="button"
              onClick={() => {
                const next = quality === 'high' ? 'low' : 'high'
                rememberQuality(next)
                setQuality(next)
              }}
            >
              {quality === 'high' ? t('qualityHigh') : t('qualityLow')}
            </button>}
          </div>
        )}
      </div>
      {!simple && <>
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
      </>}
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
      {(live.stage === 'in' || alone) && built > 0 && <Points rewards={live.rewards} language={language} />}
      {event && book && (
        // A new key plays the message again for each event.
        <p key={event} className="event-news" role="status">
          <strong lang="kn">{book.lines[`event-${event}`].kannada}</strong>
          <span>{book.lines[`event-${event}`].say} · {meaningOf(book.lines[`event-${event}`])}</span>
          <button type="button" aria-label="Listen" onClick={(e) => { void sayLine(`event-${event}`); e.currentTarget.blur() }}>🔊</button>
        </p>
      )}
      {scene && book && !tapped && !lesson && !missions.open && (
        <div className="scene-card">
          <button type="button" className="scene-learn" onClick={(e) => { setTapped(phraseOf(book.lines[scene.learn])); e.currentTarget.blur() }}>
            🎓 {t('learnThis')}: <strong lang="kn">{book.lines[scene.learn].kannada}</strong> <span>{book.lines[scene.learn].say}</span>
          </button>
          {scene.kind === 'cow' && !walking && <p>{t('useHorn')}</p>}
          {walking && (scene.canBat || batting) && (
            <button type="button" className="mode-switch" onClick={(e) => { gameRef.current?.toggleBat(); e.currentTarget.blur() }}>
              {batting ? `✕ ${t('leave')}` : `🏏 ${t('bat')} (B)`}
            </button>
          )}
          {batting && <p>{t('runs', { count: scene.runs! })} · {t('batHelp')}</p>}
        </div>
      )}
      {missions.open && !phrasesOpen && !live.partner && <MissionPanel missions={missions} status={status} onWay={simple ? (way) => gameRef.current?.mission.onWay(way) : undefined} />}
      {phrasesOpen && book && !lesson && !live.partner && (
        <PhraseBook book={book} onClose={() => setPhrasesOpen(false)} onTest={language === 'kn-IN' ? undefined : (phrase) => { setTapped(phrase); setTestNow(true) }} />
      )}
      {lesson && !live.partner && (
        <AiTalkPanel
          key={lesson.id}
          local={lesson}
          language={language}
          shop={lesson.job === 'shopkeeper' || lesson.job === 'PG owner'}
          onSay={(line) => gameRef.current?.sayAbove(line)}
          onClose={() => gameRef.current?.endLesson()}
        />
      )}
      {ride && book && !live.partner && ride.stage !== 'waiting' && ride.stage !== 'close' && (
        <RideCard ride={ride} wrong={wrong} book={book} onMap={() => setMapOpen(true)} onCancel={() => gameRef.current?.ride.cancel()} />
      )}
      {tapped && !live.partner && !lesson && <LineCard key={`${tapped.kannada} ${testNow}`} phrase={tapped} book={book} language={language} test={testNow} onClose={() => { setTapped(null); setTestNow(false) }} />}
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
      {walking && status.canSwitch && !batting && (
        <p className="city-prompt">
          <kbd>F</kbd> {t('getIn')}: {t(status.vehicle)}
        </p>
      )}
      {simple ? null : walking ? (
        <>
          <div className="city-pads city-pads-steer">
            <Joystick
              onMove={(right, forward) => gameRef.current?.setWalk(right, forward)}
            />
          </div>
          <div className="city-pads city-pads-pedals">
            {batting && <button type="button" className="pad pad-go" onPointerDown={() => gameRef.current?.swing()}>{t('hit')}</button>}
            {!batting && status.canSwitch && switchButton(t('getIn'))}
            {!batting && holdButton('run', t('run'), t('run'))}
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
