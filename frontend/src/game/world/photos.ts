import * as THREE from 'three'

/** Photos of real surfaces in public/textures. From Poly Haven (CC0), see CREDITS.md. */
export type PhotoName = 'road' | 'plaster' | 'paving' | 'grass' | 'tiles' | 'bark'

/** Average brightness of each photo. Dividing by it lets a photo add detail without changing the colour. */
export const BRIGHTNESS: Record<PhotoName, number> = { road: 0.117, plaster: 0.729, paving: 0.407, grass: 0.217, tiles: 0.037, bark: 0.224 }

/** Gives a texture at once in one plain colour. The photo replaces it when it arrives, so nobody waits for it. */
export function loadPicture(file: string, until: string, isColour: boolean, onReady?: () => void) {
  const dot = document.createElement('canvas')
  dot.width = dot.height = 1
  const pen = dot.getContext('2d')!
  pen.fillStyle = until
  pen.fillRect(0, 0, 1, 1)
  const texture = new THREE.Texture<HTMLCanvasElement | HTMLImageElement>(dot)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = isColour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
  const image = new Image()
  image.src = `/textures/${file}.webp`
  image.decode().then(() => {
    texture.dispose() // The size changes, so the graphics card needs a new one.
    texture.image = image
    texture.needsUpdate = true
    onReady?.()
  }).catch(() => console.warn(`The picture ${file} could not be loaded.`))
  return texture
}

const UNTIL: Record<PhotoName, string> = { road: '#5c5c5c', plaster: '#dedede', paving: '#a8a8a8', grass: '#768050', tiles: '#9a4a30', bark: '#787068' }

export function photo(name: PhotoName) {
  const texture = loadPicture(name, UNTIL[name], true)
  texture.anisotropy = 8
  return texture
}

/** The bumps of the same surface, so low sunlight shows its small dents. */
export function bumps(name: Exclude<PhotoName, 'bark'>) {
  const texture = loadPicture(`${name}-bumps`, '#8080ff', false)
  texture.anisotropy = 4
  return texture
}
