import * as THREE from 'three'

/** A gold ring on the ground with a tall light, seen from far away. The first child is the ring. */
export function makeBeacon() {
  const gold = new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.85 })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.16, 8, 40).rotateX(Math.PI / 2), gold)
  const light = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 3.6, 26, 28, 1, true).translate(0, 13, 0),
    new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  )
  ring.position.y = 0.3
  return new THREE.Group().add(ring, light)
}
