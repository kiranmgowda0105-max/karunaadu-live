import * as THREE from 'three'

// The phone or laptop's own Kannada font is used, so there is no font file to license.
export const FONT = '"Nirmala UI", "Noto Sans Kannada", "Kannada Sangam MN", Tunga, sans-serif'

export type SignText = { kannada: string; english: string; paint: string; ink: string }

/** Paints a signboard: big Kannada, with small English under it for newcomers. */
function paintSign(pen: CanvasRenderingContext2D, { kannada, english, paint, ink }: SignText, w: number, h: number) {
  pen.fillStyle = paint
  pen.fillRect(0, 0, w, h)
  pen.strokeStyle = ink
  pen.lineWidth = h * 0.035
  pen.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88)
  pen.fillStyle = ink
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  fitText(pen, kannada, h * 0.44, 'bold', w * 0.9)
  pen.fillText(kannada, w / 2, h * 0.42)
  fitText(pen, english, h * 0.19, '600', w * 0.9)
  pen.fillText(english, w / 2, h * 0.8)
}

/** Picks the biggest size that still fits the board. */
function fitText(pen: CanvasRenderingContext2D, text: string, size: number, weight: string, room: number) {
  pen.font = `${weight} ${size}px ${FONT}`
  const width = pen.measureText(text).width
  if (width > room) pen.font = `${weight} ${(size * room) / width}px ${FONT}`
}

/** One signboard with its own picture. Used on the bus. */
export function makeSign(kannada: string, english: string, width: number, height: number, paint: string, ink: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * height) / width)
  paintSign(canvas.getContext('2d')!, { kannada, english, paint, ink }, canvas.width, canvas.height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }))
}

const COLUMNS = 4
const ROWS = 32
const SLOT_W = 512
const SLOT_H = 128

/**
 * All the city's signs painted onto one big picture. Each board shows only its own part of it,
 * so hundreds of signs need just one texture.
 */
export class SignSheet {
  private readonly canvas = document.createElement('canvas')
  private readonly pen: CanvasRenderingContext2D
  private readonly slots = new Map<string, number>()

  /** scale makes the picture smaller, for phones. */
  constructor(scale = 1) {
    this.canvas.width = COLUMNS * SLOT_W * scale
    this.canvas.height = ROWS * SLOT_H * scale
    // Kept in normal memory, because reading it back from the graphics card stops the game for a moment.
    this.pen = this.canvas.getContext('2d', { willReadFrequently: true })!
    this.pen.scale(scale, scale)
  }

  /** Returns where the sign is on the sheet, painting it the first time. */
  place(text: SignText, width: number, height: number) {
    const shape = (width / height).toFixed(1)
    return this.slot(`${text.kannada}|${text.paint}|${shape}`, (pen) => {
      // Paint at the board's real shape, then squeeze it into the slot. The board stretches it back.
      const realWidth = SLOT_H * (width / height)
      pen.scale(SLOT_W / realWidth, 1)
      paintSign(pen, text, realWidth, SLOT_H)
    })
  }

  /** How many more different signs fit. */
  get room() {
    return COLUMNS * ROWS - this.slots.size
  }

  slot(key: string, paint: (pen: CanvasRenderingContext2D, w: number, h: number) => void) {
    let index = this.slots.get(key)
    if (index === undefined) {
      index = this.slots.size
      // Full: reuse an old sign. That is better than stopping the game.
      if (index >= COLUMNS * ROWS) index %= COLUMNS * ROWS
      this.slots.set(key, index)
      this.pen.save()
      this.pen.translate((index % COLUMNS) * SLOT_W, Math.floor(index / COLUMNS) * SLOT_H)
      this.pen.beginPath()
      this.pen.rect(0, 0, SLOT_W, SLOT_H)
      this.pen.clip()
      paint(this.pen, SLOT_W, SLOT_H)
      this.pen.restore()
    }
    const left = (index % COLUMNS) / COLUMNS
    const top = 1 - Math.floor(index / COLUMNS) / ROWS
    const edge = 0.0008 // Stay a hair inside the slot, so neighbours don't bleed in.
    return { left: left + edge, right: left + 1 / COLUMNS - edge, top: top - edge, bottom: top - 1 / ROWS + edge }
  }

  material() {
    const map = new THREE.CanvasTexture(this.canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    // Unlit, so signs stay readable in the shade, like lit shop boards.
    return new THREE.MeshBasicMaterial({ map, color: 0xeadfd8 })
  }
}
