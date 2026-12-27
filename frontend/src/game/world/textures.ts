import * as THREE from 'three'

// Every picture in the game is drawn here in code. Nothing is downloaded.

export type FacadeStyle = 'flats' | 'old' | 'office' | 'apartment'

const CELL = 256
const CELLS = 4

/** The same "random" numbers every time, so the city never changes between visits. */
export function seededRandom(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, pen: canvas.getContext('2d')! }
}

export function toTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

/**
 * Draws 16 windows in a 4 x 4 grid, each a little different.
 * The walls are nearly white, because each building adds its own colour.
 * "glow" is a second picture that is black except where a light is on.
 */
export function makeFacade(style: FacadeStyle) {
  const size = CELL * CELLS
  const { canvas, pen } = makeCanvas(size, size)
  const { canvas: glowCanvas, pen: glow } = makeCanvas(size, size)
  const random = seededRandom(style.length * 7919 + style.charCodeAt(0))
  pen.fillStyle = '#f2ede4'
  pen.fillRect(0, 0, size, size)
  glow.fillStyle = '#000'
  glow.fillRect(0, 0, size, size)

  for (let i = 0; i < CELLS * CELLS; i++) {
    const x = (i % CELLS) * CELL
    const y = Math.floor(i / CELLS) * CELL
    const lit = random() < (style === 'office' ? 0.4 : 0.32)
    DRAW[style](pen, glow, x, y, lit, random)
  }
  stainWalls(pen, size, random, style === 'old' ? 1 : 0.5)
  return { map: toTexture(canvas), glow: toTexture(glowCanvas) }
}

type Pen = CanvasRenderingContext2D
type DrawWindow = (pen: Pen, glow: Pen, x: number, y: number, lit: boolean, random: () => number) => void

function pane(pen: Pen, glow: Pen, x: number, y: number, w: number, h: number, lit: boolean, random: () => number) {
  const glass = pen.createLinearGradient(x, y, x, y + h)
  if (lit) {
    glass.addColorStop(0, '#ffd890')
    glass.addColorStop(1, '#f0a95a')
  } else {
    glass.addColorStop(0, '#5a5470')
    glass.addColorStop(0.5, '#39394f')
    glass.addColorStop(1, '#2b2c3e')
  }
  pen.fillStyle = glass
  pen.fillRect(x, y, w, h)
  if (lit) {
    glow.fillStyle = random() < 0.25 ? '#8fa9c4' : '#e0913f'
    glow.fillRect(x, y, w, h)
  }
  if (random() < 0.45) {
    // Curtains
    const curtain = random() < 0.5 ? 'rgba(190,120,100,.75)' : 'rgba(225,215,195,.7)'
    for (const p of [pen]) {
      p.fillStyle = curtain
      p.fillRect(x, y, w * 0.22, h)
      p.fillRect(x + w * 0.78, y, w * 0.22, h)
    }
  }
}

const DRAW: Record<FacadeStyle, DrawWindow> = {
  flats(pen, glow, x, y, lit, random) {
    pen.fillStyle = '#d8cfc0' // Floor line
    pen.fillRect(x, y + 236, CELL, 20)
    pen.fillStyle = '#fbf7ee'
    pen.fillRect(x + 56, y + 52, 144, 140) // Frame
    pane(pen, glow, x + 66, y + 62, 124, 120, lit, random)
    pen.fillStyle = '#fbf7ee'
    pen.fillRect(x + 124, y + 62, 7, 120)
    pen.fillStyle = '#b9ac9a' // Sill, and a small shade above
    pen.fillRect(x + 46, y + 192, 164, 10)
    pen.fillStyle = '#c9bca8'
    pen.fillRect(x + 44, y + 38, 168, 12)
    pen.fillStyle = 'rgba(40,30,40,.28)'
    pen.fillRect(x + 56, y + 50, 144, 14)
    if (random() < 0.6) {
      // Window grille, seen on almost every Bengaluru house
      pen.strokeStyle = 'rgba(40,36,44,.75)'
      pen.lineWidth = 3
      for (let bar = 0; bar < 6; bar++) pen.strokeRect(x + 66, y + 62 + bar * 20, 124, 20)
    }
  },
  old(pen, glow, x, y, lit, random) {
    pen.fillStyle = '#cfc2ae'
    pen.fillRect(x, y + 230, CELL, 26)
    pen.fillStyle = '#8a7763'
    pen.fillRect(x + 66, y + 48, 124, 156)
    pane(pen, glow, x + 76, y + 58, 104, 138, lit, random)
    // Wooden shutters, some open and some closed
    pen.fillStyle = random() < 0.5 ? '#5f7f73' : '#7c5a45'
    const open = random() < 0.65
    const boards = open ? [x + 28, x + 192] : [x + 76, x + 128]
    const width = open ? 38 : 50
    for (const left of boards) {
      pen.fillRect(left, y + 56, width, 142)
      pen.fillStyle = 'rgba(30,20,20,.3)'
      for (let slat = 0; slat < 10; slat++) pen.fillRect(left + 4, y + 62 + slat * 13.5, width - 8, 4)
      pen.fillStyle = '#6d6a55'
    }
    pen.fillStyle = 'rgba(40,30,40,.3)'
    pen.fillRect(x + 66, y + 44, 124, 12)
  },
  office(pen, glow, x, y, lit, random) {
    pen.fillStyle = '#c3c0bd'
    pen.fillRect(x, y, CELL, CELL)
    pane(pen, glow, x + 6, y + 30, 118, 186, lit, random)
    pane(pen, glow, x + 132, y + 30, 118, 186, lit && random() < 0.7, random)
    pen.fillStyle = 'rgba(255,190,150,.16)' // Sunset reflected in the glass
    pen.beginPath()
    pen.moveTo(x + 6, y + 150)
    pen.lineTo(x + 250, y + 60)
    pen.lineTo(x + 250, y + 110)
    pen.lineTo(x + 6, y + 200)
    pen.fill()
    pen.fillStyle = '#e9e6e0'
    pen.fillRect(x, y + 222, CELL, 34)
  },
  apartment(pen, glow, x, y, lit, random) {
    pen.fillStyle = '#dcd5ca'
    pen.fillRect(x, y + 238, CELL, 18)
    pen.fillStyle = '#fdfaf4'
    pen.fillRect(x + 30, y + 40, 124, 198) // Balcony door
    pane(pen, glow, x + 38, y + 48, 108, 190, lit, random)
    pen.fillStyle = '#fdfaf4'
    pen.fillRect(x + 89, y + 48, 6, 190)
    pen.fillRect(x + 178, y + 70, 60, 92)
    pane(pen, glow, x + 184, y + 76, 48, 80, random() < 0.25, random)
    pen.fillStyle = 'rgba(40,30,40,.25)'
    pen.fillRect(x + 30, y + 40, 124, 14)
  },
}

/** Rain marks and patches, so the walls look lived in. */
function stainWalls(pen: Pen, size: number, random: () => number, amount: number) {
  for (let i = 0; i < 90 * amount; i++) {
    const x = random() * size
    const y = random() * size
    const length = 40 + random() * 130
    const streak = pen.createLinearGradient(0, y, 0, y + length)
    streak.addColorStop(0, `rgba(70,55,50,${0.1 + random() * 0.16})`)
    streak.addColorStop(1, 'rgba(70,55,50,0)')
    pen.fillStyle = streak
    pen.fillRect(x, y, 3 + random() * 14, length)
  }
  for (let i = 0; i < 24 * amount; i++) {
    pen.fillStyle = `rgba(${random() < 0.5 ? '255,250,240' : '120,100,85'},${0.08 + random() * 0.12})`
    pen.beginPath()
    pen.ellipse(random() * size, random() * size, 20 + random() * 60, 12 + random() * 40, random() * 3, 0, 7)
    pen.fill()
  }
}
