import { useEffect, useRef } from 'react'
import { drawMap, drawPlayer, MAP, MAP_HEIGHT, MAP_WIDTH } from './mapDrawing.ts'
import { AREAS, type AreaId, type Place } from './world/plan.ts'

type Props = { getPlayer: () => Place | null }

const SIZE = 150
const ZOOM = 0.55 // Pixels per metre

/** The small round map in the corner. North is always up. */
export function MiniMap({ getPlayer, onOpen }: Props & { onOpen: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const sharp = Math.min(2, devicePixelRatio)
    canvas.width = canvas.height = SIZE * sharp
    const pen = canvas.getContext('2d')!
    const map = drawMap(ZOOM * sharp)
    // Ten times a second is plenty for a map, and it costs almost nothing.
    const timer = setInterval(() => {
      const player = getPlayer()
      if (!player) return
      const middle = (SIZE * sharp) / 2
      pen.fillStyle = '#b98f7e'
      pen.fillRect(0, 0, canvas.width, canvas.height)
      pen.drawImage(map, middle - (player.x - MAP.minX) * ZOOM * sharp, middle - (player.z - MAP.minZ) * ZOOM * sharp)
      drawPlayer(pen, middle, middle, player.heading, 9 * sharp)
    }, 100)
    return () => clearInterval(timer)
  }, [getPlayer])

  return (
    <button type="button" className="mini-map" aria-label="Open the full map" onClick={onOpen}>
      <canvas ref={canvasRef} />
    </button>
  )
}

/** The whole city. Pressing an area takes you there. */
export function FullMap({ getPlayer, onJump, onClose }: Props & { onJump: (area: AreaId) => void; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const map = drawMap(1.2)
    canvas.width = map.width
    canvas.height = map.height
    const pen = canvas.getContext('2d')!
    const draw = () => {
      pen.drawImage(map, 0, 0)
      const player = getPlayer()
      if (player) drawPlayer(pen, (player.x - MAP.minX) * 1.2, (player.z - MAP.minZ) * 1.2, player.heading, 20)
    }
    draw()
    const timer = setInterval(draw, 200)
    return () => clearInterval(timer)
  }, [getPlayer])

  return (
    <div className="full-map" role="dialog" aria-label="City map">
      <div className="full-map-top">
        <h2>Where do you want to go?</h2>
        <button type="button" onClick={onClose}>
          Close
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
