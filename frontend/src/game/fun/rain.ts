import * as THREE from 'three'
import type { Member } from '../people/crowd.ts'

const BOX = new THREE.Vector3(30, 16, 30)
const PAINTS = [0x2b2a33, 0xc8402f, 0x2f7d8a, 0xe2a05a, 0x5a4a8a]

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
    const cloth = new THREE.ConeGeometry(0.62, 0.3, 9, 1, true)
    this.umbrellas = new THREE.InstancedMesh(cloth, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), people)
    this.umbrellas.frustumCulled = false
    PAINTS.forEach((paint, i) => {
      for (let n = i; n < people; n += PAINTS.length) this.umbrellas.setColorAt(n, new THREE.Color(paint))
    })
    this.group.add(this.drops, this.umbrellas)
    this.group.visible = false
  }

  update(dt: number, people: Member[]) {
    this.share = Math.max(0, Math.min(1, this.share + (this.on ? dt / 4 : -dt / 6)))
    this.group.visible = this.share > 0
    if (!this.group.visible) return
    const { uniforms } = this.drops.material
    uniforms.time.value = (uniforms.time.value + dt) % 1000
    uniforms.share.value = this.share
    // People open umbrellas when it really rains.
    const matrix = new THREE.Matrix4()
    let count = 0
    if (this.share > 0.45) for (const me of people) {
      if (!me.person.root.visible || me.job !== 'walk' || count >= this.umbrellas.instanceMatrix.count) continue
      const tall = (me.character.look.height ?? 1) * 1.72
      this.umbrellas.setMatrixAt(count++, matrix.makeTranslation(me.x, me.height + tall + 0.24, me.z))
    }
    this.umbrellas.count = count
    this.umbrellas.instanceMatrix.needsUpdate = true
  }
}
