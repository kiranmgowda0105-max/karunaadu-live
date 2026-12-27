import * as THREE from 'three'

// Every simple shape stands on y = 0 and is 1 metre in size, so it can be stretched to fit.
const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
  cone: () => new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0),
  roof: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  dome: () => new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1),
  ball: () => new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0),
}
export type Shape = keyof typeof SHAPES

type Piece = { matrix: THREE.Matrix4; color: THREE.Color }

/**
 * Collects thousands of simple shapes and draws each kind in one go.
 * One draw call per shape, instead of one per object, keeps phones fast.
 */
export class ToyBatch {
  private readonly pieces = new Map<Shape, Piece[]>()
  private readonly material: THREE.Material
  private readonly castShadow: boolean

  constructor(material: THREE.Material, castShadow = true) {
    this.material = material
    this.castShadow = castShadow
  }

  /** x, y, z is the middle of the base. turn is in radians. */
  add(shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number, color: number, turn = 0) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
      new THREE.Vector3(w, h, d),
    )
    const list = this.pieces.get(shape) ?? []
    list.push({ matrix, color: new THREE.Color(color) })
    this.pieces.set(shape, list)
  }

  build(): THREE.Group {
    const group = new THREE.Group()
    for (const [shape, list] of this.pieces) {
      const mesh = new THREE.InstancedMesh(SHAPES[shape](), this.material, list.length)
      list.forEach((piece, i) => {
        mesh.setMatrixAt(i, piece.matrix)
        mesh.setColorAt(i, piece.color)
      })
      mesh.castShadow = this.castShadow
      mesh.receiveShadow = this.castShadow
      group.add(mesh)
    }
    return group
  }
}
