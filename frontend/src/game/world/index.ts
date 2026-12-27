import * as THREE from 'three'
import { buildCentre } from '../areas/centre.ts'
import { buildHsr } from '../areas/hsr.ts'
import { buildIndiranagar } from '../areas/indiranagar.ts'
import { buildKoramangala } from '../areas/koramangala.ts'
import { buildMajestic } from '../areas/majestic.ts'
import { buildStreetLife } from '../street/streetLife.ts'
import { ObstacleGrid } from '../collisions.ts'
import { buildGround } from './ground.ts'
import { CityKit } from './kit.ts'

const CHUNK_REACH = 64 // Half the diagonal of one square

/** Builds the whole city once, then hides the parts that are too far to see. */
export class City {
  readonly group = new THREE.Group()
  readonly obstacles: ObstacleGrid
  private readonly chunks: { x: number; z: number; group: THREE.Group }[]

  constructor(high: boolean) {
    const kit = new CityKit(high)
    buildGround(kit)
    buildCentre(kit)
    buildIndiranagar(kit)
    buildKoramangala(kit)
    buildHsr(kit)
    buildMajestic(kit)
    buildStreetLife(kit)
    const built = kit.build()
    this.chunks = built.chunks
    this.obstacles = new ObstacleGrid(kit.obstacles)

    const grass = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x86a45c }))
    grass.position.set(0, -0.02, 300)
    grass.receiveShadow = true
    this.group.add(built.group, grass)
  }

  /** Only squares near the player are drawn. The fog hides where they end. */
  showNear(x: number, z: number, distance: number) {
    for (const chunk of this.chunks) chunk.group.visible = Math.hypot(chunk.x - x, chunk.z - z) < distance + CHUNK_REACH
  }
}
