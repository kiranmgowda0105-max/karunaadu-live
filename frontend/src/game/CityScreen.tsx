import { useEffect, useRef, useState } from 'react'
import { CityGame, type Status } from './cityGame.ts'
import type { VehicleKind } from './driving.ts'
import Joystick from './Joystick.tsx'
import './city.css'

const CHOICES: { kind: VehicleKind; kannada: string; english: string }[] = [
  { kind: 'auto', kannada: 'ಆಟೋ', english: 'Auto' },
  { kind: 'scooter', kannada: 'ಸ್ಕೂಟರ್', english: 'Scooter' },
  { kind: 'bus', kannada: 'ಬಸ್', english: 'Bus' },
]

type Control = 'go' | 'back' | 'left' | 'right' | 'stop' | 'run'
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

export default function CityScreen() {
  const worldRef = useRef<HTMLDivElement>(null)
  const speedRef = useRef<HTMLSpanElement>(null)
  const gameRef = useRef<CityGame | null>(null)
  const heldRef = useRef(new Set<Control>())
  const dragRef = useRef({ x: 0, y: 0 })
  const [status, setStatus] = useState<Status>({ mode: 'driving', vehicle: 'auto', canSwitch: true })
  const [supported] = useState(canShow3D)

  function hold(control: Control, down: boolean) {
    const held = heldRef.current
    if (down) held.add(control)
    else held.delete(control)
    const input = gameRef.current?.input
    if (!input) return
    input.throttle = Number(held.has('go')) - Number(held.has('back'))
    input.steer = Number(held.has('left')) - Number(held.has('right'))
    input.handbrake = held.has('stop')
    input.run = held.has('run')
  }

  // The buttons change when you get in or out, so let go of everything that was held.
  useEffect(() => {
    heldRef.current.clear()
    const input = gameRef.current?.input
    if (input) Object.assign(input, { throttle: 0, steer: 0, handbrake: false, run: false })
  }, [status.mode])

  useEffect(() => {
    if (!worldRef.current) return
    // Speed changes 60 times a second, so write it straight to the page instead of re-drawing React.
    gameRef.current = new CityGame(worldRef.current, (kmh) => {
      if (speedRef.current) speedRef.current.textContent = String(kmh)
    }, setStatus)
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return // Typing, not driving.
      if (event.code === 'KeyF' && event.type === 'keydown' && !event.repeat) gameRef.current?.switchMode()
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
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', releaseAll)
      gameRef.current?.dispose()
      gameRef.current = null
    }
  }, [])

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
      </div>
      <p className="city-speed" hidden={walking}>
        <span ref={speedRef}>0</span> km/h
      </p>
      <p className="city-help">
        {walking
          ? 'W A S D to walk, Shift to run, drag to look around'
          : 'W A S D or arrows to drive, Space for the handbrake, F to get out'}
      </p>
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
            {status.canSwitch && switchButton('Get out')}
            {holdButton('back', 'Brake', 'Brake or reverse')}
            {holdButton('go', 'Go', 'Go')}
          </div>
        </>
      )}
    </div>
  )
}
