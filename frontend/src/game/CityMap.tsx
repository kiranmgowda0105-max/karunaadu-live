import { useText } from '../text/text.ts'
import { useEffect, useRef } from 'react'
import { drawMap, drawPlayer, MAP, MAP_HEIGHT, MAP_WIDTH } from './mapDrawing.ts'
import type { Point } from './world/network.ts'
import { AREAS, type AreaId, type Place } from './world/plan.ts'

type Props = { getPlayer: () => Place | null; getRoute: () => Point[] }

/** The yellow line to where the passenger wants to go. at turns metres into pixels. */
function drawRoute(pen: CanvasRenderingContext2D, route: Point[], width: number, at: (point: Point) => Point) {
  if (route.length < 2) return
  pen.lineJoin = pen.lineCap = 'round'
  for (const [color, wide] of [['#3b2433', width * 1.6], ['#ffd21f', width]] as const) {
    pen.strokeStyle = color
    pen.lineWidth = wide
    pen.beginPath()
    route.forEach((point, i) => (i ? pen.lineTo(...at(point)) : pen.moveTo(...at(point))))
    pen.stroke()
  }
  pen.fillStyle = '#c8402f'
  pen.beginPath()
  pen.arc(...at(route.at(-1)!), width * 1.7, 0, 7)
  pen.fill()
}

const SIZE = 150
const ZOOM = 0.55 // Pixels per metre

/** The small round map in the corner. North is always up. */
export function MiniMap({ getPlayer, getRoute, onOpen }: Props & { onOpen: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const sharp = Math.min(2, devicePixelRatio)
    canvas.width = canvas.height = SIZE * sharp
    const pen = canvas.getContext('2d')!
    const map = drawMap()
    // Ten times a second is plenty for a map, and it costs almost nothing.
    const timer = setInterval(() => {
      const player = getPlayer()
      if (!player) return
      const middle = (SIZE * sharp) / 2
      pen.fillStyle = '#a5b57c'
      pen.fillRect(0, 0, canvas.width, canvas.height)
      const zoom = ZOOM * sharp
      pen.drawImage(map, middle - (player.x - MAP.minX) * zoom, middle - (player.z - MAP.minZ) * zoom, map.width * zoom, map.height * zoom)
      drawRoute(pen, getRoute(), 5 * sharp, ([x, z]) => [middle + (x - player.x) * zoom, middle + (z - player.z) * zoom])
      drawPlayer(pen, middle, middle, player.heading, 9 * sharp)
    }, 100)
    return () => clearInterval(timer)
  }, [getPlayer, getRoute])

  return (
    <button type="button" className="mini-map" aria-label="Open the full map" onClick={onOpen}>
      <canvas ref={canvasRef} />
    </button>
  )
}

/** The whole city. Pressing an area takes you there. */
export function FullMap({ getPlayer, getRoute, title, onJump, onClose }: Props & { title: string; onJump: (area: AreaId) => void; onClose: () => void }) {
  const t = useText()
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const map = drawMap()
    canvas.width = map.width
    canvas.height = map.height
    const pen = canvas.getContext('2d')!
    const draw = () => {
      pen.drawImage(map, 0, 0)
      drawRoute(pen, getRoute(), 16, ([x, z]) => [x - MAP.minX, z - MAP.minZ])
      const player = getPlayer()
      if (player) drawPlayer(pen, player.x - MAP.minX, player.z - MAP.minZ, player.heading, 36)
    }
    draw()
    const timer = setInterval(draw, 200)
    return () => clearInterval(timer)
  }, [getPlayer, getRoute])

  return (
    <div className="full-map" role="dialog" aria-label="City map">
      <div className="full-map-top">
        <h2>{title}</h2>
        <button type="button" onClick={onClose}>
          {t('close')}
        </button>
      </div>
      <div className="full-map-sheet" style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}>
        <canvas ref={canvasRef} />
        {AREAS.map((area) => (
          <button
            key={area.id}
            type="button"
            className="full-map-area"
            style={{
              left: `${((area.landmark.x - MAP.minX) / MAP_WIDTH) * 100}%`,
              top: `${((area.landmark.z - MAP.minZ) / MAP_HEIGHT) * 100}%`,
            }}
            onClick={() => onJump(area.id)}
          >
            <span lang="kn">{area.kannada}</span>
            <small>{area.english}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
