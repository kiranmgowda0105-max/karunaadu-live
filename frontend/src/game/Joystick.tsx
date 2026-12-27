import { useRef } from 'react'

const REACH = 44

/** A round thumb pad for phones. Reports how far it is pushed, from -1 to 1 each way. */
export default function Joystick({ onMove }: { onMove: (right: number, forward: number) => void }) {
  const knob = useRef<HTMLDivElement>(null)

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = event.currentTarget.getBoundingClientRect()
    let x = event.clientX - (box.left + box.width / 2)
    let y = event.clientY - (box.top + box.height / 2)
    const length = Math.hypot(x, y)
    if (length > REACH) [x, y] = [(x / length) * REACH, (y / length) * REACH]
    knob.current!.style.transform = `translate(${x}px, ${y}px)`
    onMove(x / REACH, -y / REACH)
  }

  function release() {
    knob.current!.style.transform = ''
    onMove(0, 0)
  }

  return (
    <div
      className="joystick"
      role="application"
      aria-label="Walk"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div ref={knob} className="joystick-knob" />
    </div>
  )
}
