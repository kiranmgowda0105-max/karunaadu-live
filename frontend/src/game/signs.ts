import * as THREE from 'three'

// The phone or laptop's own Kannada font is used, so there is no font file to license.
const FONT = '"Nirmala UI", "Noto Sans Kannada", "Kannada Sangam MN", Tunga, sans-serif'

/** A painted signboard: big Kannada, with small English under it for newcomers. */
export function makeSign(kannada: string, english: string, width: number, height: number, paint: string, ink: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * height) / width)
  const pen = canvas.getContext('2d')!
  const h = canvas.height
  pen.fillStyle = paint
  pen.fillRect(0, 0, 512, h)
  pen.strokeStyle = ink
  pen.lineWidth = 6
  pen.strokeRect(9, 9, 494, h - 18)
  pen.fillStyle = ink
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  fitText(pen, kannada, h * 0.42, 'bold')
  pen.fillText(kannada, 256, h * 0.42)
  fitText(pen, english, h * 0.17, 'normal')
  pen.fillText(english, 256, h * 0.8)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  // Basic material: signs stay readable even in the shade, like lit shop boards.
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }))
}

/** Picks the biggest size that still fits the board. */
function fitText(pen: CanvasRenderingContext2D, text: string, size: number, weight: string) {
  pen.font = `${weight} ${size}px ${FONT}`
  const width = pen.measureText(text).width
  if (width > 460) pen.font = `${weight} ${(size * 460) / width}px ${FONT}`
}
