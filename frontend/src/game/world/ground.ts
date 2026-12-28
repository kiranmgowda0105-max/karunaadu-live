import * as THREE from 'three'
import { layer } from './flat.ts'
import type { CityKit, Section } from './kit.ts'
import type { MaterialName } from './materials.ts'
import { LAND, NODE_SIZE, roadGap, walkLine, type Edge } from './network.ts'
import type { Patch, Region } from './patches.ts'
import { edgesOf } from '../street/dressRoads.ts'
import { areaAt, AREAS, GRASSY, type AreaId, BREAKER_HALF, BREAKER_HEIGHT, groundHeight, KERB, ROAD_TOP, SPEED_BREAKERS } from './plan.ts'

const PAINT = 0xe8e6de
/** Shapes are triangles, so ask for one flat colour per area: warm earth, or paving in busy places. */
const EARTH: Record<Patch['id'], number> = { centre: 0xfaf6e6, mgroad: 0xe2d8ca, indiranagar: 0xe0d2bc, koramangala: 0xe2d2ba, hsr: 0xfaf6e6, majestic: 0xd8ccbc }

type Paints = Record<MaterialName, THREE.Material>

/** The flat layers of one area: road, footpath, earth, grass and water. */
export function groundOf(patch: Patch, paints: Paints): Section {
  const group = new THREE.Group()
  const lawns = GRASSY.has(patch.id) ? [...patch.land, ...patch.green] : patch.green
  const tinted = (name: MaterialName, color: number) => {
    const material = paints[name].clone() as THREE.MeshLambertMaterial
    // clone() forgets the code that lays pictures out in metres, so hand it over.
    material.onBeforeCompile = paints[name].onBeforeCompile
    material.customProgramCacheKey = paints[name].customProgramCacheKey
    material.color.set(color)
    return material
  }
  group.add(
    layer(patch.roads, ROAD_TOP, paints.road),
    layer(patch.paths, KERB, tinted('paving', 0xf2e6d6), 1),
    layer(patch.land, KERB - 0.02, tinted(GRASSY.has(patch.id) ? 'grass' : 'paving', EARTH[patch.id])),
    layer(patch.green, KERB + 0.01, tinted('grass', 0xffffff), 2),
    softEdges(lawns, tinted('grass', 0xffffff)),
    layer(patch.water, 0.06, tinted('water', 0x3c5a58)),
    kerbs(patch),
  )
  const { x, z } = AREAS.find((area) => area.id === patch.id)!
  return { x, z, group }
}

/** Grass grows a little over the edge of the paving, and fades away there. */
function softEdges(lawns: Region[], material: THREE.Material) {
  const OUT = 0.55
  const position: number[] = []
  const color: number[] = []
  for (const ring of lawns.flat()) {
    const area = ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)
    ring.forEach(([x1, z1], i) => {
      const [x2, z2] = ring[(i + 1) % ring.length]
      const length = Math.hypot(x2 - x1, z2 - z1)
      if (length < 0.2) return
      const [dx, dz] = [(x2 - x1) / length, (z2 - z1) / length]
      const [nx, nz] = area > 0 ? [dz * OUT, -dx * OUT] : [-dz * OUT, dx * OUT]
      const pieces = Math.ceil(length / 5)
      for (let p = 0; p < pieces; p++) {
        const [a, b] = [(p / pieces) * length, ((p + 1) / pieces) * length]
        const [ax, az, bx, bz] = [x1 + dx * a, z1 + dz * a, x1 + dx * b, z1 + dz * b]
        // Not over the kerb.
        if (roadGap((ax + bx) / 2 + nx, (az + bz) / 2 + nz) < 0.3) continue
        const y = KERB + 0.015
        const corners = [[ax, az, 1], [bx, bz, 1], [bx + nx, bz + nz, 0], [ax + nx, az + nz, 0]]
        // All triangles face up.
        for (const k of dx * nz - dz * nx > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
          position.push(corners[k][0], y, corners[k][1])
          color.push(1, 1, 1, corners[k][2])
        }
      }
    })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  Object.assign(material, { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

/** Kerb stones along every road edge. */
function kerbs(patch: Patch) {
  const position: number[] = []
  const normal: number[] = []
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    for (const p of [a, b, c, a, c, d]) {
      position.push(...p)
      normal.push(...n)
    }
  }
  const top = KERB + 0.03
  for (const ring of patch.roads.flat()) {
    ring.forEach(([x1, z1], i) => {
      const [x2, z2] = ring[(i + 1) % ring.length]
      // Where two areas share a road, the road goes on. No kerb across it.
      if (roadGap((x1 + x2) / 2, (z1 + z2) / 2) < -1.2) return
      const length = Math.hypot(x2 - x1, z2 - z1) || 1
      // Outlines have the road on their left, so away from the road is to the right.
      const [nx, nz] = [((z2 - z1) / length) * 0.24, (-(x2 - x1) / length) * 0.24]
      quad([x1, 0, z1], [x2, 0, z2], [x2, top, z2], [x1, top, z1], [-nx / 0.24, 0, -nz / 0.24])
      quad([x1, top, z1], [x2, top, z2], [x2 + nx, top, z2 + nz], [x1 + nx, top, z1 + nz], [0, 1, 0])
    })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  // The normals above are already right, so don't let Three.js turn them for the back side.
  const material = new THREE.MeshLambertMaterial({ color: 0xb9b3a8, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

/** Lane lines, crossings, speed breakers, and the wall around the city. */
export function buildMarks(kit: CityKit, id: AreaId) {
  for (const edge of edgesOf(id)) marks(kit, edge)
  for (const b of SPEED_BREAKERS) {
    if (areaAt(b.x, b.z).id !== id) continue
    const turn = Math.atan2(b.dx, b.dz)
    for (let i = -3; i <= 3; i++) {
      // Seven thin slices make a smooth hump, painted in yellow and black.
      const along = (i / 3.5) * BREAKER_HALF
      const h = ROAD_TOP + BREAKER_HEIGHT * Math.cos((i / 3.6) * (Math.PI / 2))
      for (let side = -b.half + 0.5; side < b.half; side += 1) {
        kit.add('plain', 'box', b.x + b.dx * along + b.dz * side, 0, b.z + b.dz * along - b.dx * side, 1, h, 0.33, Math.round(side + b.half) % 2 ? 0xe2b93b : 0x3a343c, turn)
      }
    }
  }
  boundary(kit, id)
}

function marks(kit: CityKit, edge: Edge) {
  const [start, end] = [NODE_SIZE[edge.a] + 5, edge.length - NODE_SIZE[edge.b] - 5]
  const top = ROAD_TOP + 0.012
  const line = (x: number, z: number, dx: number, dz: number, side: number, length: number, width: number) =>
    kit.add('plain', 'box', x + dz * side, 0, z - dx * side, width, top, length, PAINT, Math.atan2(dx, dz))
  // The paint stops at a speed breaker.
  const flat = (x: number, z: number, dx: number, dz: number) => [-1.3, 0, 1.3].every((a) => groundHeight(x + dx * a, z + dz * a) <= ROAD_TOP)
  if (!edge.oneway) walkLine(edge.points, start, 6, (x, z, dx, dz, along) => along < end && flat(x, z, dx, dz) && line(x, z, dx, dz, 0, 2.6, 0.16))
  if (edge.half >= 4.5) walkLine(edge.points, start, 4, (x, z, dx, dz, along) => {
    // One line only where the road really ends there, not between two joined carriageways.
    if (along < end) for (const side of [-1, 1]) if (roadGap(x + dz * side * (edge.half + 0.6), z - dx * side * (edge.half + 0.6)) > 0.3) line(x, z, dx, dz, side * (edge.half - 0.5), 4, 0.12)
  })
  // Striped crossings where a road for cars meets another road.
  if (edge.half < 3.5) return
  for (const at of [NODE_SIZE[edge.a] + 3, edge.length - NODE_SIZE[edge.b] - 3]) {
    if (edge.length < 30) continue
    walkLine(edge.points, at, edge.length * 2, (x, z, dx, dz) => {
      for (let side = -edge.half + 0.9; side < edge.half - 0.3; side += 1.4) line(x, z, dx, dz, side, 2.6, 0.7)
    })
  }
}

/** Folk-style flowers and suns painted on the wall. */
function mural(kit: CityKit, x: number, z: number, turn: number) {
  const inks = [0xfaf0df, 0xb5302a, 0x23527a, 0xf2b63c]
  for (let i = -1; i <= 1; i++) {
    const [cx, cz] = [x + Math.cos(turn) * i * 3.4, z - Math.sin(turn) * i * 3.4]
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2
      const [side, up] = [Math.cos(a) * 0.55, Math.sin(a) * 0.55]
      kit.add('plain', 'ball', cx + Math.cos(turn) * side, 1.05 + up, cz - Math.sin(turn) * side, 0.36, 0.36, 0.38, inks[(i + 2) % 4], turn)
    }
    kit.add('plain', 'ball', cx, 1, cz, 0.5, 0.5, 0.4, inks[(i + 3) % 4], turn)
  }
}

/** A painted compound wall at the edge of the world, so nobody drives off the map. */
function boundary(kit: CityKit, id: AreaId) {
  const colors = [0xd98f6a, 0xe6c07a, 0x7fae9f, 0xc97a86]
  LAND.forEach(([x1, z1], i) => {
    const [x2, z2] = LAND[(i + 1) % LAND.length]
    const length = Math.hypot(x2 - x1, z2 - z1)
    const steps = Math.ceil(length / 14)
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps
      const [x, z] = [x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]
      if (areaAt(x, z).id !== id) continue
      const turn = Math.atan2(-(z2 - z1), x2 - x1)
      kit.add('plain', 'box', x, 0, z, length / steps, 2.3, 0.3, colors[(i + s) % 4], turn)
      kit.add('plain', 'box', x, 2.3, z, length / steps, 0.14, 0.5, 0xf3e6cd, turn)
      if ((i + s) % 3 === 0) mural(kit, x, z, turn)
    }
  })
}
