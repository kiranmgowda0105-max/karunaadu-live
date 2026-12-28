import { ModelBuilder } from '../modelBuilder.ts'

/** A full travel backpack with a rolled mat, for someone who has just arrived. It is worn at the back of a standing person. */
export function makeBackpack() {
  const [red, dark, straps] = [0xd9572b, 0x3a3f4a, 0x2b2f38]
  return new ModelBuilder()
    .rounded(0, 1.22, 0.27, 0.36, 0.52, 0.2, red, 0.07).rounded(0, 1.12, 0.39, 0.27, 0.25, 0.09, dark, 0.04).rounded(0, 1.45, 0.27, 0.33, 0.13, 0.22, dark, 0.05)
    .rod(0, 1.58, 0.27, 0.075, 0.44, 0x4a7fb0, { rz: Math.PI / 2 }, 12)
    .box(-0.13, 1.3, 0.0, 0.05, 0.4, 0.025, straps, { rx: 0.1 }).box(0.13, 1.3, 0.0, 0.05, 0.4, 0.025, straps, { rx: 0.1 })
    .rod(0.21, 1.1, 0.29, 0.04, 0.22, 0x9fd0e0)
    .build()
}
