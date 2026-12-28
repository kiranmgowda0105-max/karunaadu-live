import * as THREE from 'three'
import type { Point } from './network.ts'
import type { Region } from './patches.ts'

/** Cuts a flat shape into triangles that all face up. Holes are left open. */
export function trianglesOf([outline, ...holes]: Region): { points: Point[]; index: number[] } {
  const corners = (ring: Point[]) => ring.map(([x, z]) => new THREE.Vector2(x, z))
  const points = [outline, ...holes].flat()
  const index: number[] = []
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(corners(outline), holes.map(corners))) {
    const turn = (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) - (points[b][1] - points[a][1]) * (points[c][0] - points[a][0])
    index.push(a, ...(turn > 0 ? [c, b] : [b, c]))
  }
  return { points, index }
}

/** One flat layer of the ground, for example all the roads of an area. */
export function layer(regions: Region[], y: number, material: THREE.Material, above = 0) {
  // Layers lie only a few centimetres apart. This tells the graphics card which one is on top, so that they never flicker far away.
  Object.assign(material, { polygonOffset: above > 0, polygonOffsetFactor: -above, polygonOffsetUnits: -above * 4 })
  const position: number[] = []
  const index: number[] = []
  for (const region of regions) {
    const shape = trianglesOf(region)
    const start = position.length / 3
    for (const [x, z] of shape.points) position.push(x, y, z)
    for (const i of shape.index) index.push(start + i)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}
