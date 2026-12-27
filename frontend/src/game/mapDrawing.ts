import { AREAS, BLOCKS, EDGE, ROADS } from './world/plan.ts'

/** The part of the world shown on the map, in metres. */
export const MAP = { minX: -460, maxX: 480, minZ: -140, maxZ: 750 }
export const MAP_WIDTH = MAP.maxX - MAP.minX
export const MAP_HEIGHT = MAP.maxZ - MAP.minZ

/** Draws the whole city from above, using the same plan the 3D city is built from. */
export function drawMap(scale: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(MAP_WIDTH * scale)
  canvas.height = Math.round(MAP_HEIGHT * scale)
  const pen = canvas.getContext('2d')!
  pen.scale(scale, scale)
  pen.translate(-MAP.minX, -MAP.minZ)
  pen.fillStyle = '#b98f7e'
  pen.fillRect(MAP.minX, MAP.minZ, MAP_WIDTH, MAP_HEIGHT)
  pen.fillStyle = '#a5b57c'
  pen.beginPath()
  EDGE.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)))
  pen.closePath()
  pen.fill()

  for (const block of BLOCKS) {
    pen.fillStyle = AREAS.find((a) => a.id === block.area)!.color
    pen.fillRect(block.minX, block.minZ, block.maxX - block.minX, block.maxZ - block.minZ)
  }
  pen.fillStyle = '#7fa85a' // Parks and the playground
  pen.fillRect(-69, 11, 58, 58)
  pen.fillRect(272, 262, 66, 56)
  pen.fillRect(29, 189, 112, 112)
  pen.fillStyle = '#7fa85a'
  pen.fillRect(270, 570, 150, 120)
  pen.fillStyle = '#6fb3c9' // The lake
  pen.beginPath()
  pen.roundRect(275, 588, 140, 84, 42)
  pen.fill()

  pen.fillStyle = '#4c4250'
  for (const r of ROADS) {
    const [from, length, across] = [r.from - r.half, r.to - r.from + r.half * 2, r.at - r.half]
    if (r.axis === 'x') pen.fillRect(across, from, r.half * 2, length)
    else pen.fillRect(from, across, length, r.half * 2)
  }
  pen.strokeStyle = '#b17fd0' // The metro line
  pen.lineWidth = 4
  pen.setLineDash([12, 6])
  pen.beginPath()
  pen.moveTo(118, 80)
  pen.lineTo(452, 80)
  pen.stroke()
  pen.setLineDash([])
  pen.fillStyle = '#e6d3b8'
  pen.fillRect(-46, -58, 92, 26)
  for (const { landmark } of AREAS) {
    pen.fillStyle = '#ffd24a'
    pen.strokeStyle = '#3b2433'
    pen.lineWidth = 3
    pen.beginPath()
    pen.arc(landmark.x, landmark.z, 9, 0, 7)
    pen.fill()
    pen.stroke()
  }
  return canvas
}

/** The player's arrow, pointing the way they face. */
export function drawPlayer(pen: CanvasRenderingContext2D, x: number, y: number, heading: number, size: number) {
  pen.save()
  pen.translate(x, y)
  pen.rotate(-heading)
  pen.fillStyle = '#ffffff'
  pen.strokeStyle = '#c8402f'
  pen.lineWidth = size * 0.22
  pen.beginPath()
  pen.moveTo(0, -size)
  pen.lineTo(size * 0.7, size * 0.8)
  pen.lineTo(0, size * 0.4)
  pen.lineTo(-size * 0.7, size * 0.8)
  pen.closePath()
  pen.stroke()
  pen.fill()
  pen.restore()
}
