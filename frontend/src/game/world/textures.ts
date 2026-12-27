import * as THREE from 'three'

// Every picture in the game is drawn here in code. Nothing is downloaded.

export type FacadeStyle = 'flats' | 'old' | 'office' | 'apartment' | 'stone'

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
  return { map: toTexture(canvas), glow: toTexture(glowCanvas), shine: shineOf(canvas) }
}

/** Dark parts of a wall picture are glass, so they are made smooth and reflect the sky. Walls stay rough. */
function shineOf(source: HTMLCanvasElement) {
  const { canvas, pen } = makeCanvas(512, 512)
  pen.drawImage(source, 0, 0, 512, 512)
  const picture = pen.getImageData(0, 0, 512, 512)
  for (let i = 0; i < picture.data.length; i += 4) {
    const brightness = (picture.data[i] + picture.data[i + 1] + picture.data[i + 2]) / 3
    // The green channel is roughness: low is shiny.
    picture.data[i] = picture.data[i + 1] = picture.data[i + 2] = brightness < 110 ? 35 : 235
  }
  pen.putImageData(picture, 0, 0)
  const texture = toTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  return texture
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
  // Tall arched windows between half pillars, for grand public buildings.
  stone(pen, glow, x, y, lit, random) {
    pen.fillStyle = '#dcd0bc'
    pen.fillRect(x, y + 232, CELL, 24)
    pen.fillStyle = '#fffaf0'
    pen.fillRect(x, y, CELL, 12)
    for (const side of [0, CELL - 34]) {
      pen.fillStyle = '#fff8ea'
      pen.fillRect(x + side, y + 12, 34, 220)
      pen.fillStyle = 'rgba(120,95,70,.25)'
      pen.fillRect(x + side + 26, y + 12, 8, 220)
    }
    pen.fillStyle = '#c3b49b'
    pen.beginPath()
    pen.arc(x + 128, y + 92, 62, Math.PI, 0)
    pen.fill()
    pen.fillRect(x + 66, y + 92, 124, 132)
    pen.save()
    glow.save()
    for (const p of [pen, glow]) {
      p.beginPath()
      p.arc(x + 128, y + 94, 50, Math.PI, 0)
      p.lineTo(x + 178, y + 222)
      p.lineTo(x + 78, y + 222)
      p.clip()
    }
    pane(pen, glow, x + 78, y + 44, 100, 178, lit, random)
    pen.restore()
    glow.restore()
    pen.fillStyle = '#6b5240'
    pen.fillRect(x + 125, y + 44, 6, 178)
    pen.fillRect(x + 78, y + 128, 100, 6)
  },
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

/** Worn asphalt: speckled stones, faded tyre tracks, cracks and old patches. Covers 12 x 12 metres. */
export function makeAsphalt() {
  const size = 1024
  const { canvas, pen } = makeCanvas(size, size)
  const random = seededRandom(4242)
  pen.fillStyle = '#625c5e'
  pen.fillRect(0, 0, size, size)
  for (let i = 0; i < 26000; i++) {
    const shade = random()
    pen.fillStyle = shade < 0.5 ? 'rgba(30,26,36,.35)' : shade < 0.93 ? 'rgba(150,138,140,.28)' : 'rgba(215,200,190,.4)'
    const s = 1 + random() * 2.4
    pen.fillRect(random() * size, random() * size, s, s)
  }
  // Everything big is repeated on every side, so the picture has no visible edges when tiled.
  const tiled = (draw: () => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        pen.save()
        pen.translate(dx, dy)
        draw()
        pen.restore()
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const [x, y, r, dark] = [random() * size, random() * size, 60 + random() * 170, random() < 0.55]
    tiled(() => {
      const spot = pen.createRadialGradient(x, y, 0, x, y, r)
      spot.addColorStop(0, dark ? 'rgba(38,32,44,.3)' : 'rgba(170,150,145,.2)')
      spot.addColorStop(1, 'rgba(0,0,0,0)')
      pen.fillStyle = spot
      pen.fillRect(x - r, y - r, r * 2, r * 2)
    })
  }
  for (let i = 0; i < 9; i++) {
    let [x, y] = [random() * size, random() * size]
    const points = [[x, y]]
    for (let step = 0; step < 14; step++) points.push([(x += (random() - 0.45) * 50), (y += (random() - 0.4) * 50)])
    tiled(() => {
      pen.strokeStyle = 'rgba(26,22,30,.7)'
      pen.lineWidth = 2
      pen.beginPath()
      points.forEach(([px, py], n) => (n ? pen.lineTo(px, py) : pen.moveTo(px, py)))
      pen.stroke()
    })
  }
  return toTexture(canvas)
}

/** Interlocking footpath tiles, some darker and some broken. Covers 3 x 3 metres. */
export function makeTiles() {
  const size = 512
  const { canvas, pen } = makeCanvas(size, size)
  const random = seededRandom(99)
  const [columns, rows] = [6, 12]
  const [w, h] = [size / columns, size / rows]
  pen.fillStyle = '#8f7f70'
  pen.fillRect(0, 0, size, size)
  for (let row = 0; row < rows; row++) {
    for (let column = -1; column < columns; column++) {
      const x = column * w + (row % 2 ? w / 2 : 0)
      const light = 222 + ((row * 7 + ((column + columns) % columns) * 13) % 5) * 7
      pen.fillStyle = `rgb(${light},${light - 8},${light - 20})`
      pen.fillRect(x + 2, row * h + 2, w - 4, h - 4)
      if (column === columns - 1 && row % 2) pen.fillRect(x - size + 2, row * h + 2, w - 4, h - 4)
    }
  }
  for (let i = 0; i < 1800; i++) {
    pen.fillStyle = `rgba(90,70,60,${random() * 0.2})`
    const s = 1 + random() * 4
    pen.fillRect(random() * size, random() * size, s, s)
  }
  return toTexture(canvas)
}

/** Soft light and dark patches, used for grass and to dirty plain walls a little. */
export function makeBlotches(strength: number, speckles: number) {
  const size = 512
  const { canvas, pen } = makeCanvas(size, size)
  const random = seededRandom(31)
  pen.fillStyle = '#f0ece6'
  pen.fillRect(0, 0, size, size)
  for (let i = 0; i < 70; i++) {
    const [x, y, r] = [random() * size, random() * size, 20 + random() * 90]
    const dark = random() < 0.6
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const spot = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        spot.addColorStop(0, dark ? `rgba(80,65,60,${strength})` : `rgba(255,255,250,${strength})`)
        spot.addColorStop(1, 'rgba(0,0,0,0)')
        pen.fillStyle = spot
        pen.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }
  for (let i = 0; i < speckles; i++) {
    pen.fillStyle = random() < 0.5 ? 'rgba(60,70,30,.16)' : 'rgba(255,255,220,.13)'
    pen.fillRect(random() * size, random() * size, 1.5, 1.5 + random() * 2)
  }
  return toTexture(canvas)
}
