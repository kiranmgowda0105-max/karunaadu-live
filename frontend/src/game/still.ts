import * as THREE from 'three'

// three.js works out the place of every object again for every picture. A phone feels that quickly:
// the city has about 1900 objects that never move, and each person has 23 bones.

/** For things that never move: works out their places once and never again. */
export function standStill(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  root.updateMatrixWorld = () => {}
}

/** For things that are often hidden: costs nothing while nobody can see it. */
export function restWhileHidden(root: THREE.Object3D) {
  const update = root.updateMatrixWorld
  root.updateMatrixWorld = (force) => {
    if (root.visible) update.call(root, force)
  }
}
