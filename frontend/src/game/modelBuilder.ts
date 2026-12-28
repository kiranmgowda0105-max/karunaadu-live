import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** One material for every painted thing. The colour is stored in the shape itself. */
export const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.6 })
export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true })
export const GLASS = new THREE.MeshStandardMaterial({
  color: 0x9fc0cc,
  roughness: 0.08,
  metalness: 0.3,
  transparent: true,
  opacity: 0.35,
  side: THREE.DoubleSide,
  forceSinglePass: true, // Otherwise three.js prepares it again twice for every picture.
})

type Tilt = { rx?: number; ry?: number; rz?: number }

/**
 * Builds a model from many small coloured parts, then joins them into one.
 * An auto has about 40 parts. Joined, the graphics card draws it in one go.
 */
export class ModelBuilder {
  private readonly parts: THREE.BufferGeometry[] = []

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt?: Tilt) {
    return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, color, tilt)
  }

  rounded(x: number, y: number, z: number, w: number, h: number, d: number, color: number, r = 0.08, tilt?: Tilt) {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, r), x, y, z, color, tilt)
  }

  /** Stands upright unless tilted. */
  rod(x: number, y: number, z: number, r: number, length: number, color: number, tilt?: Tilt, sides = 8) {
    return this.add(new THREE.CylinderGeometry(r, r, length, sides), x, y, z, color, tilt)
  }

  ball(x: number, y: number, z: number, r: number, color: number) {
    return this.add(new THREE.SphereGeometry(r, 12, 8), x, y, z, color)
  }

  add(shape: THREE.BufferGeometry, x: number, y: number, z: number, color: number, { rx = 0, ry = 0, rz = 0 }: Tilt = {}) {
    const part = shape.index ? shape.toNonIndexed() : shape
    part.deleteAttribute('uv')
    part.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
    const { r, g, b } = new THREE.Color(color)
    const count = part.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.parts.push(part)
    return this
  }

  geometry() {
    const joined = mergeGeometries(this.parts)
    this.parts.forEach((part) => part.dispose())
    return joined
  }

  build(material: THREE.Material = PAINT) {
    const mesh = new THREE.Mesh(this.geometry(), material)
    mesh.castShadow = mesh.receiveShadow = material === PAINT
    return mesh
  }
}
