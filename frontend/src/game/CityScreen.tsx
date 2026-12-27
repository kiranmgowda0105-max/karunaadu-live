import { useEffect, useRef, useState } from 'react'
import { CityGame } from './cityGame.ts'
import type { VehicleKind } from './driving.ts'
import './city.css'

const CHOICES: { kind: VehicleKind; kannada: string; english: string }[] = [
  { kind: 'auto', kannada: 'ಆಟೋ', english: 'Auto' },
  { kind: 'scooter', kannada: 'ಸ್ಕೂಟರ್', english: 'Scooter' },
  { kind: 'bus', kannada: 'ಬಸ್', english: 'Bus' },
]

type Control = 'go' | 'back' | 'left' | 'right' | 'stop'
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
  const [vehicle, setVehicle] = useState<VehicleKind>('auto')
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
  }

  useEffect(() => {
    if (!worldRef.current) return
    // Speed changes 60 times a second, so write it straight to the page instead of re-drawing React.
    gameRef.current = new CityGame(worldRef.current, (kmh) => {
      if (speedRef.current) speedRef.current.textContent = String(kmh)
    })
    const onKey = (event: KeyboardEvent) => {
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

  function choose(kind: VehicleKind) {
    setVehicle(kind)
    gameRef.current?.setVehicle(kind)
  }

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
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) gameRef.current?.look(e.movementX, e.movementY)
        }}
      />
      <div className="city-vehicles" role="group" aria-label="Choose a vehicle">
        {CHOICES.map(({ kind, kannada, english }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={vehicle === kind}
            onClick={(e) => {
              choose(kind)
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
      <p className="city-speed">
        <span ref={speedRef}>0</span> km/h
      </p>
      <p className="city-help">Drive with W A S D or the arrow keys. Space is the handbrake.</p>
      <div className="city-pads city-pads-steer">
        {holdButton('left', '◀', 'Steer left')}
        {holdButton('right', '▶', 'Steer right')}
      </div>
      <div className="city-pads city-pads-pedals">
        {holdButton('back', 'Brake', 'Brake or reverse')}
        {holdButton('go', 'Go', 'Go')}
      </div>
    </div>
  )
}
