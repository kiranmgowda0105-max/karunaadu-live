import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Person } from '../person.ts'

const BOX = new THREE.Vector3(30, 16, 30)
const COLORS = [0x2b2a33, 0xc8402f, 0x2f7d8a, 0xe2a05a, 0x5a4a8a].map((paint) => new THREE.Color(paint))

/** A sudden shower. The drops live in a box around the camera and are moved by the graphics card. */
export class Rain {
  readonly group = new THREE.Group()
  /** 0 is dry and 1 is pouring. It changes slowly. */
  share = 0
  on = false
  private readonly drops: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly umbrellas: THREE.InstancedMesh

  constructor(amount: number, people: number) {
    const spots = new Float32Array(amount * 6)
    const ends = new Float32Array(amount * 2)
    for (let i = 0; i < amount; i++) {
      const [x, y, z] = [Math.random() * BOX.x, Math.random() * BOX.y, Math.random() * BOX.z]
      spots.set([x, y, z, x, y, z], i * 6)
      ends[i * 2 + 1] = 1
    }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.BufferAttribute(spots, 3))
    lines.setAttribute('end', new THREE.BufferAttribute(ends, 1))
    this.drops = new THREE.LineSegments(lines, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, box: { value: BOX }, share: { value: 0 } },
      vertexShader: `
        uniform float time;
        uniform vec3 box;
        attribute float end;
        void main() {
          vec3 spot = position;
          spot.y -= time * 15.0;
          // Wrap around the camera, so the rain is everywhere you go.
          vec3 corner = cameraPosition - box * 0.5;
          spot = corner + mod(spot - corner, box);
          spot.y += end * 0.55;
          spot.x += end * 0.05;
          gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
        }`,
      fragmentShader: `
        uniform float share;
        void main() { gl_FragColor = vec4(0.82, 0.87, 0.95, 0.34 * share); }`,
    }))
    this.drops.frustumCulled = false
    this.umbrellas = new THREE.InstancedMesh(makeUmbrella(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true }), people)
    this.umbrellas.castShadow = true
    this.umbrellas.frustumCulled = false
    for (let n = 0; n < people; n++) this.umbrellas.setColorAt(n, COLORS[0])
    this.group.add(this.drops, this.umbrellas)
    this.group.visible = false
  }

  update(dt: number) {
    this.share = Math.max(0, Math.min(1, this.share + (this.on ? dt / 4 : -dt / 6)))
    this.group.visible = this.share > 0
    if (!this.group.visible) return
    const { uniforms } = this.drops.material
    uniforms.time.value = (uniforms.time.value + dt) % 1000
    uniforms.share.value = this.share
  }

  /** People open umbrellas when it really rains, and hold them in their right hand. Call this after everyone has moved. */
  cover(people: { person: Person; wants: boolean }[]) {
    const wet = this.share > 0.45
    if (!wet && !this.umbrellas.count) return
    let count = 0
    for (const { person, wants } of people) {
      const holds = wet && wants && person.root.visible && count < this.umbrellas.instanceMatrix.count
      person.umbrella = holds
      const place = holds && person.umbrellaPlace()
      if (!place) continue
      this.umbrellas.setMatrixAt(count, place)
      this.umbrellas.setColorAt(count++, COLORS[person.choice % COLORS.length])
    }
    this.umbrellas.count = count
    this.umbrellas.instanceMatrix.needsUpdate = true
    this.umbrellas.instanceColor!.needsUpdate = true
  }
}

/** Curved cloth on eight ribs, a thin steel shaft and a dark handle. The hand holds it at 0, 0, 0. */
function makeUmbrella() {
  const [ribs, rings, reach, top] = [8, 4, 0.56, 0.86]
  const cloth: THREE.Vector3[] = []
  const spot = (ring: number, i: number) => {
    const out = ring / rings
    // Between two ribs the edge is pulled in a little.
    const r = reach * out * (i % 2 ? 0.93 : 1)
    const angle = (i / (ribs * 2)) * Math.PI * 2
    return new THREE.Vector3(Math.cos(angle) * r, top - 0.24 * out ** 2 + (i % 2 ? 0.02 * out : 0), Math.sin(angle) * r)
  }
  for (let ring = 0; ring < rings; ring++) for (let i = 0; i < ribs * 2; i++) {
    const [a, b, c, d] = [spot(ring, i), spot(ring, i + 1), spot(ring + 1, i + 1), spot(ring + 1, i)]
    if (ring) cloth.push(a, b, c)
    cloth.push(a, c, d)
  }
  const paint = (shape: THREE.BufferGeometry, color: number) => {
    const plain = shape.index ? shape.toNonIndexed() : shape
    plain.deleteAttribute('uv')
    const { r, g, b } = new THREE.Color(color)
    const colors = new Float32Array(plain.getAttribute('position').count * 3).map((_, i) => [r, g, b][i % 3])
    return plain.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  }
  const canopy = new THREE.BufferGeometry().setFromPoints(cloth)
  canopy.computeVertexNormals()
  return mergeGeometries([
    paint(canopy, 0xffffff),
    paint(new THREE.CylinderGeometry(0.007, 0.007, top + 0.06, 6).translate(0, top / 2 + 0.03, 0), 0x9a9da2),
    paint(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 8).translate(0, -0.02, 0), 0x2a211c),
  ])
}
