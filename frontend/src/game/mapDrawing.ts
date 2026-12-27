import { EDGES, LAND, type Point } from './world/network.ts'
import { PATCHES, type Kind, type Region } from './world/patches.ts'
import { AREAS } from './world/plan.ts'

const xs = LAND.map(([x]) => x)
const zs = LAND.map(([, z]) => z)
/** The part of the world shown on the map, in metres. */
export const MAP = { minX: Math.min(...xs) - 30, maxX: Math.max(...xs) + 30, minZ: Math.min(...zs) - 30, maxZ: Math.max(...zs) + 30 }
export const MAP_WIDTH = MAP.maxX - MAP.minX
export const MAP_HEIGHT = MAP.maxZ - MAP.minZ

const COLORS: Partial<Record<Kind, string>> = {
  government: '#8c5a3c', station: '#6a4a93', hindu: '#c8402f', christian: '#c8402f', muslim: '#c8402f', jain: '#c8402f', sikh: '#c8402f', buddhist: '#c8402f',
  shops: '#d9a27a', cafe: '#d9a27a', market: '#d9a27a', hotel: '#d9a27a',
}

let picture: HTMLCanvasElement | null = null

/** Draws the whole city from above, once, at one pixel per metre. It uses the same map as the 3D city. */
export function drawMap() {
  if (picture) return picture
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(MAP_WIDTH)
  canvas.height = Math.round(MAP_HEIGHT)
  const pen = canvas.getContext('2d')!
  pen.translate(-MAP.minX, -MAP.minZ)
  pen.fillStyle = '#a5b57c'
  pen.fillRect(MAP.minX, MAP.minZ, MAP_WIDTH, MAP_HEIGHT)
  const shape = (region: Region, color: string) => {
    pen.fillStyle = color
    pen.beginPath()
    for (const ring of region) {
      ring.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)))
      pen.closePath()
    }
    pen.fill('evenodd')
  }
  const line = (points: Point[], width: number, color: string) => {
    pen.strokeStyle = color
    pen.lineWidth = width
    pen.lineJoin = pen.lineCap = 'round'
    pen.beginPath()
    points.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)))
    pen.stroke()
  }
  shape([LAND], '#eadcc2')
  for (const patch of PATCHES) {
    for (const region of patch.green) shape(region, '#8fb768')
    for (const region of patch.water) shape(region, '#6fb3c9')
    for (const { kind, outline } of patch.buildings) shape([outline], COLORS[kind] ?? '#cdb795')
  }
  for (const { points, half } of EDGES) line(points, half * 2 + 3, '#fff6e2')
  for (const { points, half } of EDGES) line(points, half * 2, half > 4.5 ? '#6a5b66' : '#85747e')
  for (const patch of PATCHES) {
    pen.setLineDash([10, 7])
    for (const { raised, points } of patch.rails) line(points, 4, raised ? '#8a3fb5' : '#3a343c')
    pen.setLineDash([])
  }
  for (const { landmark } of AREAS) {
    pen.fillStyle = '#ffd24a'
    pen.strokeStyle = '#3b2433'
    pen.lineWidth = 4
    pen.beginPath()
    pen.arc(landmark.x, landmark.z, 15, 0, 7)
    pen.fill()
    pen.stroke()
  }
  return (picture = canvas)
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
