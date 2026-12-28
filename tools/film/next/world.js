// The teaser world: four floating islands and a road of light. Runs inside the page of the game's dev server,
// so it can use the game's own auto and people. Everything here depends only on the second t.
window.makeNext = async (sharp) => {
  const text = await (await fetch('/src/game/modelBuilder.ts')).text()
  const THREE = await import(text.match(/from "([^"]*three\.js[^"]*)"/)[1])
  const jsm = (p) => import(`/node_modules/three/examples/jsm/${p}.js`)
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { RoomEnvironment }, { mergeGeometries, mergeVertices }, { makeVehicle }, { setRider, seatedPerson }, { Person }, looks] = await Promise.all([
    jsm('postprocessing/EffectComposer'), jsm('postprocessing/RenderPass'), jsm('postprocessing/UnrealBloomPass'), jsm('postprocessing/OutputPass'), jsm('environments/RoomEnvironment'), jsm('utils/BufferGeometryUtils'),
    import('/src/game/vehicles/makers.ts'), import('/src/game/vehicles/model.ts'), import('/src/game/person.ts'), import('/src/game/people/looks.ts')])

  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, v) => a + (b - a) * v
  const ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v) }, out = (v) => 1 - (1 - clamp(v)) ** 3
  const noise = (x, y, z) => (Math.sin(x * 1.7 + Math.sin(y * 1.3 + z)) + Math.sin(y * 1.9 + Math.sin(z * 1.1 + x * 0.7)) + Math.sin(z * 1.6 + Math.sin(x * 1.5 + y * 0.6))) / 3

  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#000;overflow:hidden'
  const [W, H] = [innerWidth, innerHeight]
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(sharp); renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  document.body.append(renderer.domElement)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, W / H, 0.5, 4000)
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.22
  scene.fog = new THREE.Fog(0xffffff, 300, 1500)
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1)
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 700 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.25
  scene.add(sun, sun.target, hemi)

  // --- The builder: many painted shapes, joined to one mesh
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), gold = new THREE.MeshStandardMaterial({ color: 0xffc558, metalness: 0.85, roughness: 0.28, emissive: 0x7a4a08, emissiveIntensity: 0.35 })
  const tint = (g, color, vary = 0) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.deleteAttribute('uv1'); const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3), s = 1 + (rnd() - 0.5) * vary; for (let i = 0; i < n; i++) a.set([c.r * s, c.g * s, c.b * s], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g }
  const windows = new THREE.MeshBasicMaterial({ color: 0x2a1408 })
  class Kit {
    parts = []; golden = []; lit = []
    add(g, x, y, z, color, { rx = 0, ry = 0, rz = 0 } = {}, vary = 0) { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); color === 'gold' ? this.golden.push(tint(g, 0xffffff)) : color === 'lit' ? this.lit.push(tint(g, 0xffffff)) : this.parts.push(tint(g, color, vary)); return this }
    box(x, y, z, w, h, d, c, r, v) { return this.add(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, c, r, v) }
    rod(x, y, z, r, h, c, r2 = r, n = 16) { return this.add(new THREE.CylinderGeometry(r2, r, h, n), x, y + h / 2, z, c) }
    dome(x, y, z, r, c, tall = 1.15, ribs = 0) { const pts = []; for (let i = 0; i <= 18; i++) { const a = i / 18; pts.push(new THREE.Vector2(r * Math.max(0.001, Math.cos(a * Math.PI / 2) ** 0.62 * (1 + 0.1 * Math.sin(a * Math.PI))), r * tall * (Math.sin(a * Math.PI / 2) + 0.18 * a ** 6))) } const g = new THREE.LatheGeometry(pts, 40); if (ribs) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.03 * Math.abs(Math.cos(a * ribs / 2)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } g.computeVertexNormals() } return this.add(g, x, y, z, c) }
    spike(x, y, z, h) { return this.add(new THREE.ConeGeometry(h * 0.09, h, 10), x, y + h / 2, z, 'gold').add(new THREE.SphereGeometry(h * 0.15, 12, 8), x, y + h * 0.12, z, 'gold').add(new THREE.SphereGeometry(h * 0.1, 12, 8), x, y + h * 0.36, z, 'gold') }
    /** A wall with a row of open arches. The wall looks to +z. */
    arches(x, y, z, w, h, count, c, inside, ry = 0, thick = 1.2) {
      const one = w / count, shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map((p) => new THREE.Vector2(...p)))
      for (let i = 0; i < count; i++) { const m = -w / 2 + one * (i + 0.5), a = one * 0.36, top = h * 0.8, hole = new THREE.Path(); hole.moveTo(m - a, 0.15); hole.lineTo(m - a, top - a); hole.quadraticCurveTo(m - a, top - a * 0.2, m, top); hole.quadraticCurveTo(m + a, top - a * 0.2, m + a, top - a); hole.lineTo(m + a, 0.15); hole.closePath(); shape.holes.push(hole) }
      const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 6 }), turn = { ry }
      this.add(g, x, y, z, c, turn)
      const back = new THREE.PlaneGeometry(w - 0.4, h - 0.3).translate(0, h / 2, -0.9); return this.add(back, x, y, z, inside, turn)
    }
    build(parent, material = paint) { for (const [parts, m] of [[this.parts, material], [this.golden, gold], [this.lit, windows]]) if (parts.length) { const mesh = new THREE.Mesh(mergeGeometries(parts), m); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); if (m === material) this.mesh = mesh } return this }
  }

  // --- A floating island: a wavy top, and rock that gets thin below
  function island(x, y, z, r, grass, rock, wild = 1) {
    const group = new THREE.Group(); group.position.set(x, y, z); scene.add(group)
    const edge = (a) => r * (1 + 0.09 * noise(Math.cos(a) * 2 + x, Math.sin(a) * 2, z) * wild)
    const rows = 26, around = 120, places = [], colors = [], index = [], g1 = new THREE.Color(grass), r1 = new THREE.Color(rock), dark = r1.clone().multiplyScalar(0.45), c = new THREE.Color()
    const profile = [[0, 0], [0.3, 0], [0.6, 0], [0.8, 0], [0.92, 0], [0.98, -0.006], [1, -0.03], [0.97, -0.07]]
    for (let i = 1; i <= rows - 8; i++) { const v = i / (rows - 8); profile.push([0.95 * (1 - v) ** 0.75 + 0.012, -0.07 - v ** 1.25 * 0.95]) }
    profile.forEach(([far, down], k) => { for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, e = edge(a) * far, rough = k > 7 ? 1 + 0.17 * noise(Math.cos(a) * 5, down * 13, Math.sin(a) * 5 + x) : 1, px = Math.cos(a) * e * rough, pz = Math.sin(a) * e * rough, py = down * r * (k > 7 ? 1 + 0.12 * noise(Math.cos(a) * 7, 3, Math.sin(a) * 7) : 1); places.push(px, py, pz); k < 7 ? c.copy(g1).multiplyScalar(0.93 + 0.12 * noise(px * 0.09, 1, pz * 0.09)) : c.copy(r1).lerp(dark, clamp(-down * 1.2 + 0.25 * noise(px * 0.1, py * 0.3, pz * 0.1))); colors.push(c.r, c.g, c.b) } })
    for (let k = 0; k + 1 < profile.length; k++) for (let i = 0; i < around; i++) { const a = k * (around + 1) + i, b = a + around + 1; index.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(index); g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); mesh.receiveShadow = mesh.castShadow = true; group.add(mesh)
    // Small rocks float around it.
    const kit = new Kit(); for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = r * (1.05 + rnd() * 0.4), s = 1 + rnd() * 5; kit.add(blob(s, 1, 0.25), Math.cos(a) * d, -r * rnd() * 0.6, Math.sin(a) * d, rock, {}, 0.3) } kit.build(group)
    group.userData.edge = edge
    return group
  }
  function blob(r, detail = 3, rough = 0.18, flat = 1) { const raw = new THREE.IcosahedronGeometry(r, detail); raw.deleteAttribute('uv'); raw.deleteAttribute('normal'); const g = mergeVertices(raw, r * 0.001), p = g.attributes.position, s = rnd() * 50; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = 1 + rough * noise(v.x / r * 1.9 + s, v.y / r * 1.9, v.z / r * 1.9 + s); p.setXYZ(i, v.x * k, v.y * k * flat, v.z * k) } g.computeVertexNormals(); return g }
  const roundTree = (kit, x, z, s, c) => { kit.rod(x, 0, z, 0.35 * s, 4 * s, 0x6b4a35, 0.22 * s, 7); for (let i = 0; i < 6; i++) { const a = i * 1.05 + x; kit.add(blob((1.6 + rnd() * 0.7) * s, 2, 0.3), x + Math.cos(a) * 1.4 * s * (i ? 1 : 0), (4.6 + (i % 3) * 0.9) * s, z + Math.sin(a) * 1.4 * s * (i ? 1 : 0), c, {}, 0.3) } }
  const palm = (kit, x, z, h, lean = 0.12) => {
    const turn = rnd() * 6.28, bend = [0, 0.33, 0.66, 1].map((v) => V(x + Math.cos(turn) * lean * h * v * v, h * v, z + Math.sin(turn) * lean * h * v * v)), top = bend[3].toArray(); kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bend), 10, 0.3, 8), 0, 0, 0, 0x8a6b4e)
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28 + rnd() * 0.3, long = 4.2 + rnd(), up = 0.9 + (i % 3) * 0.4, g = new THREE.PlaneGeometry(1.25, long, 4, 8).translate(0, long / 2, 0), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const v = p.getY(k) / long, side = p.getX(k); p.setXYZ(k, side * (Math.sin(Math.min(1, v * 1.15 + 0.08) * 3.1) + 0.05), up * long * 0.42 * (v - v * v * 1.55) - Math.abs(side) * 0.55, v * long * 0.92) } g.computeVertexNormals(); kit.add(g, top[0], top[1] + 0.3, top[2], 0x4f8a3c, { ry: a }, 0.3) }
    for (let i = 0; i < 4; i++) kit.add(new THREE.SphereGeometry(0.33, 8, 6), top[0] + Math.cos(i * 1.6) * 0.42, top[1] - 0.15, top[2] + Math.sin(i * 1.6) * 0.42, 0x7a8a35)
  }
  const twoSided = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })

  // --- A palace. Its bulbs are kept as points, so they can switch on one after another.
  function palace(kit, { wall, trim, inside, dome, small }, bulbs) {
    const line = (a, b, step = 0.85) => { const n = Math.max(1, Math.round(a.distanceTo(b) / step)); for (let i = 0; i <= n; i++) bulbs?.push(a.clone().lerp(b, i / n)) }
    const ring = (x, y, z, r, n) => { for (let i = 0; i < n; i++) bulbs?.push(V(x + Math.cos(i / n * 6.283) * r, y, z + Math.sin(i / n * 6.283) * r)) }
    const floors = (x, z, w, d, count, h, arches) => { for (let f = 0; f < count; f++) { const y = 2 + f * h, zf = z + d / 2; kit.box(x, y, z, w - 5, h, d - 5, wall); kit.arches(x, y, zf - 1.2, w, h, arches, wall, inside); kit.arches(x, y, z - d / 2 + 1.2, w, h, arches, wall, inside, Math.PI); for (const s of [-1, 1]) kit.arches(x + s * (w / 2 - 1.2), y, z, d, h, Math.max(2, Math.round(d / (w / arches))), wall, inside, s * Math.PI / 2)
      kit.box(x, y + h - 0.35, z, w + 1.6, 0.7, d + 1.6, trim)
      for (const yy of [y + h + 0.5]) { line(V(x - w / 2 - 0.8, yy, zf + 0.9), V(x + w / 2 + 0.8, yy, zf + 0.9)); for (const s of [-1, 1]) line(V(x + s * (w / 2 + 0.9), yy, zf + 0.8), V(x + s * (w / 2 + 0.9), yy, z - d / 2)) }
      const one = w / arches; for (let i = 0; i < arches; i++) { const m = x - w / 2 + one * (i + 0.5), a = one * 0.4, top = y + h * 0.84; line(V(m - a, y + 0.6, zf + 0.25), V(m - a, top - a, zf + 0.25), 0.75); line(V(m + a, y + 0.6, zf + 0.25), V(m + a, top - a, zf + 0.25), 0.75); for (let k = 1; k < 8; k++) { const q = k / 8 * Math.PI; bulbs?.push(V(m - Math.cos(q) * a, top - a + Math.sin(q) * a, zf + 0.25)) } } } return 2 + count * h }
    const crown = (x, y, z, r, c, spike, n = 12) => { kit.rod(x, y, z, r * 1.02, r * 0.55, wall, r * 1.02, 24); kit.rod(x, y + r * 0.55, z, r * 1.16, 0.45, trim, r * 1.16, 24); kit.dome(x, y + r * 0.55 + 0.4, z, r, c, 1.1, 16); kit.spike(x, y + r * 1.78, z, spike); ring(x, y + r * 0.62, z, r * 1.2, Math.round(r * 9)); for (let i = 0; i < n; i++) for (let k = 1; k < 11; k++) { const a = i / n * 6.283, q = k / 11 * Math.PI / 2, far = r * Math.cos(q) ** 0.62 * (1 + 0.1 * Math.sin(k / 11 * Math.PI)) + 0.18; bulbs?.push(V(x + Math.cos(a) * far, y + r * 0.55 + 0.4 + Math.sin(q) * r * 1.1, z + Math.sin(a) * far)) } }
    kit.box(0, 0, 0, 104, 2, 34, trim).box(0, 0, 19, 30, 1.4, 6, trim).box(0, 0, 22, 34, 0.7, 7, trim)
    const low = floors(0, 0, 98, 24, 2, 8, 21), mid = floors(0, 0, 30, 28, 3, 8.6, 5)
    kit.box(0, low, 0, 100, 0.8, 26, trim)
    for (let i = -11; i <= 11; i++) if (Math.abs(i) > 3) { kit.rod(i * 4.3, low, 11.5, 0.8, 1.4, wall, 0.8, 10); kit.dome(i * 4.3, low + 1.4, 11.5, 0.95, small, 1.2) }
    for (const x of [-46, 46, -24, 24]) for (const z of [10, -10]) { const big = Math.abs(x) > 40; kit.rod(x, 0, z, big ? 5.4 : 3.8, low + (big ? 8 : 4), wall, big ? 5 : 3.5, 20); crown(x, low + (big ? 8 : 4), z, big ? 5 : 3.4, small, big ? 4.5 : 3.2); for (let k = 1; k < 5; k++) ring(x, k * 5, z, (big ? 5.7 : 4), big ? 34 : 24) }
    for (const x of [-12.5, 12.5]) for (const z of [11.5, -11.5]) { kit.rod(x, mid, z, 2.4, 6, wall, 2.3, 16); crown(x, mid + 6, z, 2.5, small, 2.8, 8) }
    kit.box(0, mid, 0, 20, 7, 20, wall).arches(0, mid, 9.4, 18, 7, 3, wall, inside).box(0, mid + 7, 0, 21.5, 0.8, 21.5, trim); line(V(-10.8, mid + 8, 10.9), V(10.8, mid + 8, 10.9)); for (const s of [-1, 1]) line(V(s * 10.8, mid, 10.6), V(s * 10.8, mid + 8, 10.6))
    kit.rod(0, mid + 7.8, 0, 7.6, 5, wall, 7.4, 32); ring(0, mid + 13, 0, 8, 70); crown(0, mid + 11.5, 0, 7.6, dome, 9, 20)
  }
  const glow = (size) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, on: { value: 0 }, size: { value: size * H * sharp / 1080 } },
    vertexShader: 'attribute vec3 color; attribute float wait; uniform float t,on,size; varying vec3 c; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); float a=smoothstep(wait,wait+.12,on); float flash=1.+3.*smoothstep(wait,wait+.1,on)*(1.-smoothstep(wait+.1,wait+.5,on)); c=color*a*flash*(.82+.18*sin(t*9.+wait*91.+position.x*3.)); gl_Position=projectionMatrix*p; gl_PointSize=max(1.6,size/-p.z)*step(.01,a); }',
    fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,d); gl_FragColor=vec4(c*a*a*2.2,a); }' })
  function lights(points, wait, color, size, parent) { const g = new THREE.BufferGeometry().setFromPoints(points), c = [], w = []; points.forEach((p, i) => { const q = new THREE.Color(typeof color === 'function' ? color(p, i) : color); c.push(q.r, q.g, q.b); w.push(wait(p, i)) }); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('wait', new THREE.Float32BufferAttribute(w, 1)); const m = new THREE.Points(g, glow(size)); m.frustumCulled = false; parent.add(m); return m }

  // --- 1. Bengaluru: a white house with domes, tall blocks and trees
  const PLACES = { B: [0, 0, 0], M: [330, 40, -260], H: [400, 90, -580], G: [60, 60, -660] }
  const B = island(...PLACES.B, 92, 0x5f8f45, 0x8a6a55)
  { const k = new Kit(), small = new THREE.Group(); small.scale.setScalar(0.8); small.position.z = -12; B.add(small); const white = 0xeee6d8; palace(k, { wall: white, trim: 0xd8cbb8, inside: 0x4a4a58, dome: 0xf4eee2, small: 0xf4eee2 }); k.build(small)
    const c = new Kit(); for (let i = 0; i < 30; i++) { const a = Math.PI * (1.02 + (i / 30) * 0.96), d = 58 + rnd() * 22, h = 12 + rnd() * 34, w = 7 + rnd() * 5, x = Math.cos(a) * d, z = Math.sin(a) * d, tone = [0xe9c9a6, 0xd9a58a, 0xc9d3d6, 0xf0e2c4, 0xb9c7b0][i % 5]; c.box(x, 0, z, w, h, w, tone, {}, 0.1); for (let f = 1; f < h / 3 - 1; f++) c.box(x, f * 3 + 0.5, z, w + 0.12, 1.3, w * 0.72, 0x31465a).box(x, f * 3 + 0.5, z, w * 0.72, 1.3, w + 0.12, 0x31465a); c.box(x, h, z, w + 0.7, 0.6, w + 0.7, 0xfff4e2) }
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, d = 34 + rnd() * 50, x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 22 && Math.abs(z - 45) > 9 && Math.hypot(x, z) < 82) roundTree(c, x, z, 0.8 + rnd() * 0.6, [0x5d8f3f, 0x74a048, 0xe58bb4, 0xd9603a][i % 4]) }
    c.box(0, 0.02, 45, 152, 0.12, 9.5, 0x3c3a42); for (let i = -18; i < 19; i++) c.box(i * 4, 0.1, 45, 2, 0.1, 0.28, 0xfff2cf); for (const s of [-1, 1]) c.box(0, 0.02, 45 + s * 5.6, 152, 0.3, 1.6, 0xcdbfae); c.build(B) }

  // --- 2. Mysuru: the palace at night
  const M = island(...PLACES.M, 96, 0x3d6a3c, 0x7d5f70)
  const bulbs = []; { const k = new Kit(); palace(k, { wall: 0xc99a70, trim: 0x9c6c48, inside: 'lit', dome: 'gold', small: 0xc25068 }, bulbs); k.build(M)
    const c = new Kit(); c.box(0, 0.02, 62, 150, 0.12, 9.5, 0x3c3a42).box(0, 0.03, 40, 26, 0.1, 36, 0xc9a07c); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) roundTree(c, s * (22 + i * 8), 34 + (i % 2) * 8, 0.8, 0x4b7f42); for (let i = 0; i < 26; i++) { const a = Math.PI * (1.05 + i / 26 * 0.9), d = 70 + rnd() * 12; palm(c, Math.cos(a) * d, Math.sin(a) * d, 13 + rnd() * 6) } c.build(M, twoSided) }
  for (const s of [-1, 1]) for (let i = 0; i < 60; i++) bulbs.push(V(s * 13.4, 0.8 + Math.abs(Math.sin(i / 60 * 15)) * 1.2, 22 + i * 0.58))
  const bulbLights = lights(bulbs, (p) => 0.1 + Math.hypot(p.x * 0.5, p.y - 2) / 62, (p, i) => (i % 9 === 0 ? 0xffd890 : 0xff9d2e), 850, M)
  const windowsGlow = new THREE.PointLight(0xffa040, 0, 160, 1.2); windowsGlow.position.set(0, 24, 68); M.add(windowsGlow)
  const bursts = []; for (let i = 0; i < 15; i++) { const n = 420, at = V((rnd() - 0.5) * 190, 78 + rnd() * 42, -40 - rnd() * 40), color = [0xff4d6d, 0xffc53d, 0x4dd9ff, 0xb77dff, 0x6dff9a][i % 5], way = []; for (let k = 0; k < n; k++) { const y = 1 - 2 * (k + 0.5) / n, r = Math.sqrt(1 - y * y), a = k * 2.39996; way.push(V(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(0.86 + rnd() * 0.2)) }
    const m = lights(way.map((v) => v.clone()), () => 0, () => (rnd() < 0.18 ? 0xffffff : color), 1150, M); bursts.push({ m, way, at, start: 2.0 + i * 0.4, size: 24 + rnd() * 16 }) }

  // --- 3. Hampi: stone, boulders and a chariot that builds itself
  const Hm = island(...PLACES.H, 94, 0xc79a5c, 0xa8744a)
  const stone = 0xd7a673, stones = []
  { const c = new Kit(); for (let p = 0; p < 15; p++) { const a = Math.PI * (0.98 + p / 15 * 1.05), d = 52 + rnd() * 26, big = 7 + rnd() * 8, x = Math.cos(a) * d, z = Math.sin(a) * d; for (let i = 0; i < 9; i++) c.add(blob(big * (1 - i * 0.075), 3, 0.2, 0.82), x + (rnd() - 0.5) * big * (i > 7 ? 0.25 : i > 4 ? 0.9 : 2.1), big * 0.3 + (i > 4 ? big * 0.75 : 0) + (i > 7 ? big * 0.65 : 0), z + (rnd() - 0.5) * big * (i > 7 ? 0.25 : i > 4 ? 0.9 : 2.1), [0xd19a63, 0xc48a58, 0xdcae78][i % 3], { ry: rnd() * 6 }, 0.15) }
    // A tall temple gate behind it.
    const TX = 36
    for (let f = 0; f < 10; f++) { const w = 26 - f * 1.9, d = 16 - f * 1.1, y = f * 4.4; c.box(TX, y, -44, w, 3.5, d, 0xe2b98a).box(TX, y + 3.5, -44, w + 1.4, 0.9, d + 1.4, 0xc99763); const n = 9 - Math.floor(f / 2); for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (w - 2); c.box(TX + x, y + 0.2, -44 + d / 2, 1.1, 3, 1, 0xf0cfa0).add(new THREE.SphereGeometry(0.75, 10, 8), TX + x, y + 4.9, -44 + d / 2 + 0.3, 0xe7c08c) } c.box(TX, y + 0.2, -44 + d / 2 + 0.4, 3.4 - f * 0.18, 2.9, 0.6, 0x4a2f22) }
    c.add(new THREE.CylinderGeometry(2.4, 2.4, 9, 20).rotateZ(Math.PI / 2), TX, 45.5, -44, 0xe2b98a); for (let i = -3; i <= 3; i++) c.spike(TX + i * 1.25, 47.6, -44, 3)
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * 25, z = 30 - i * 10; for (const q of [-2.2, 2.2]) c.box(x + q, 0, z, 1.3, 7.5, 1.3, 0xdcae78, {}, 0.1).box(x + q, 7.3, z, 2.2, 0.8, 2.2, 0xc99763); if (i < 5) c.box(x, 8.1, z - 5, 7, 0.9, 11.5, 0xcf9f6a, {}, 0.1) }
    c.box(0, 0.02, 57, 150, 0.12, 9.5, 0x6b4a38); for (let i = 0; i < 10; i++) palm(c, (rnd() < 0.5 ? -1 : 1) * (40 + rnd() * 22), 8 + rnd() * 34, 10 + rnd() * 5); c.build(Hm, twoSided) }
  { // The chariot: every stone is a mesh of its own, so each can fly to its place.
    const put = (make, order) => { const k = new Kit(); make(k); const g = new THREE.Group(); k.build(g); g.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(V()); for (const m of g.children) m.geometry.translate(-mid.x, -mid.y, -mid.z); const a = rnd() * 6.283, d = 30 + rnd() * 45; stones.push({ g, home: mid, from: V(Math.cos(a) * d, 12 + rnd() * 46, Math.sin(a) * d * 0.7), spin: V(rnd() * 9 - 4.5, rnd() * 9 - 4.5, rnd() * 9 - 4.5), order: order + rnd() * 0.25 }); Hm.add(g); return stones.at(-1) }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put((k) => k.box(s * (9 - i * 0.5) / 1, i * 1.05, 0, 18 - i, 1, 15 - i * 0.8, [stone, 0xe6bd8a, 0xc99460, 0xe2b480][i]), i * 0.12)
    for (const x of [-10.5, 10.5]) for (const z of [-8.3, 8.3]) { const w = put((k) => { const face = { rx: Math.PI / 2 }; k.add(new THREE.CylinderGeometry(4.6, 4.6, 1.5, 48), x, 4.7, z, 0xcf9a64, face).add(new THREE.TorusGeometry(4.1, 0.42, 10, 48), x, 4.7, z + Math.sign(z) * 0.75, 0xf0cb98).add(new THREE.TorusGeometry(2.3, 0.28, 10, 36), x, 4.7, z + Math.sign(z) * 0.75, 0xf0cb98).add(new THREE.SphereGeometry(1, 20, 12), x, 4.7, z + Math.sign(z) * 0.7, 0xf6d7a8); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; k.add(new THREE.SphereGeometry(0.5, 10, 8).scale(1.7, 0.75, 0.6).rotateZ(a), x + Math.cos(a) * 3.2, 4.7 + Math.sin(a) * 3.2, z + Math.sign(z) * 0.8, 0xf0cb98) } }, 0.75); w.wheel = Math.sign(z) }
    for (const x of [-8, -3, 3, 8]) for (const z of [-5.2, 5.2]) put((k) => { k.box(x, 4.2, z, 1.9, 1.2, 1.9, 0xe6bd8a).rod(x, 5.4, z, 0.72, 5.4, stone, 0.66, 12).box(x, 10.8, z, 2.1, 0.9, 2.1, 0xe6bd8a); for (let i = 0; i < 3; i++) k.rod(x, 6.4 + i * 1.6, z, 0.95, 0.35, 0xf0cb98, 0.95, 12) }, 1.0)
    put((k) => k.box(0, 4.2, 0, 11, 7.4, 7.6, 0xc58d59).box(0, 4.3, 3.85, 3, 5.6, 0.2, 0xffa94a), 1.15)
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put((k) => k.box(s * (5.6 - i * 0.9), 11.7 + i * 1.35, 0, 11.2 - i * 1.8, 1.25, 15 - i * 2.6, [0xe6bd8a, 0xcf9a64, 0xf0cb98][i]), 1.35 + i * 0.14)
    for (let i = 0; i < 4; i++) put((k) => { const w = 8.4 - i * 1.8; k.box(0, 15.8 + i * 2, 0, w, 1.9, w * 0.86, i % 2 ? 0xe6bd8a : 0xd7a673); for (const x of [-1, 0, 1]) k.add(new THREE.SphereGeometry(0.62, 10, 8), x * w * 0.36, 17.6 + i * 2, w * 0.43, 0xf0cb98) }, 1.8 + i * 0.13)
    put((k) => { k.dome(0, 23.8, 0, 2.2, 0xe6bd8a, 1.1, 12); k.spike(0, 26.2, 0, 4.4) }, 2.4) }
  const heart = new THREE.PointLight(0xff9a3c, 0, 60, 1.5); heart.position.set(0, 9, 10); Hm.add(heart)

  // --- 4. Mangaluru: a beach, a lighthouse, and a sea that falls over the edge
  const G = island(...PLACES.G, 98, 0xf0d6a0, 0x9a8468)
  { const p = G.children[0].geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > -4) p.setY(i, p.getY(i) - 4 * ease((-8 - p.getZ(i)) / 14)); G.children[0].geometry.computeVertexNormals() }
  const boats = [], beam = new THREE.Group()
  { const c = new Kit(), hill = blob(15, 4, 0.12, 0.42); c.add(hill, -46, -0.6, -12, 0x6a9a4c)
    for (let i = 0; i < 8; i++) c.add(new THREE.CylinderGeometry(3.9 - i * 0.2, 4.1 - i * 0.2, 4, 28), -46, 7 + i * 4, -12, i % 2 ? 0xfdf6ea : 0xe0403a); c.rod(-46, 37, -12, 3.6, 0.7, 0x3a3f4a, 3.6, 24).rod(-46, 37.7, -12, 1.8, 3.4, 0xfff0b0, 1.8, 20).dome(-46, 41.1, -12, 2.3, 0xe0403a).spike(-46, 43.5, -12, 2.4)
    for (const [x, z, t] of [[-20, 24, 0.2], [-4, 32, -0.1], [-66, 14, 0.7], [16, 30, 0.1], [36, 33, -0.2], [-34, 14, 0.4]]) { const a = { ry: t }; c.box(x, 0, z, 9, 4.6, 7, [0xfff3dd, 0xf6d9b0, 0xdfeee6][Math.abs(x) % 3], a); const roof = new THREE.CylinderGeometry(0.2, 6.6, 3.6, 4, 1).rotateY(Math.PI / 4).scale(1.15, 1, 0.95); c.add(roof, x, 6.4, z, 0xc4552f, a); c.add(new THREE.BoxGeometry(1.8, 3, 0.2).translate(0, -0.7, 3.55), x, 2.2, z, 0x2f6f86, a) }
    for (let i = 0; i < 34; i++) palm(c, -78 + i * 4.7 + rnd() * 3, 14 + rnd() * 24 - (i % 3) * 4, 10 + rnd() * 6, 0.22)
    c.box(0, 0.02, 52, 150, 0.12, 9.5, 0x4a444c); c.build(G, twoSided)
    for (let i = 0; i < 9; i++) { const k = new Kit(), hue = [0xe8453c, 0x2f80c9, 0xf6b52c, 0x2fae7a][i % 4], hull = new THREE.SphereGeometry(1, 24, 12, 0, 6.283, Math.PI / 2, Math.PI / 2).scale(6.2, 2.1, 1.8), p = hull.attributes.position; for (let q = 0; q < p.count; q++) p.setY(q, p.getY(q) + (p.getX(q) / 6.2) ** 2 * 1.7); hull.computeVertexNormals(); k.add(hull, 0, 1.4, 0, hue).add(new THREE.SphereGeometry(1, 20, 6, 0, 6.283, 0, 0.4).scale(13, 0.6, 3.5), 0, 0.9, 0, 0x8a5a3a).box(-2, 1.3, 0, 2.6, 2, 2, 0xfff3dd).box(-2, 3.3, 0, 3.2, 0.3, 2.6, hue).rod(1.2, 1.2, 0, 0.12, 6.5, 0x6b4a35, 0.08, 6); const flag = new THREE.PlaneGeometry(2.2, 1.3); k.add(flag, 2.35, 6.9, 0, hue); const b = new THREE.Group(); k.build(b, twoSided); b.position.set(-34 + (i % 5) * 19 + rnd() * 6, 0, -28 - Math.floor(i / 5) * 22 - rnd() * 8); b.rotation.y = rnd() * 0.9 - 0.4; G.add(b); boats.push(b) }
    beam.position.set(-46, 39.5, -12); G.add(beam); for (const s of [0, Math.PI]) { const g = new THREE.CylinderGeometry(0.8, 11, 130, 28, 1, true).translate(0, -65, 0).rotateZ(Math.PI / 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float d; void main(){ d=abs(position.x)/130.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float d; void main(){ gl_FragColor=vec4(vec3(1.,.86,.55)*pow(1.-d,2.)*.42,1.); }' })); m.rotation.y = s; beam.add(m) } }
  const water = { uniforms: { t: { value: 0 }, sunWay: { value: V(0, 1, 0) }, sky: { value: new THREE.Color() } } }
  const waveGLSL = 'float wave(vec2 p,float t){ return .42*sin(p.x*.16+t*1.3)+.34*sin(p.y*.21-t*1.1+p.x*.07)+.16*sin(p.x*.5+p.y*.4+t*2.1); }'
  { const rows = 90, cols = 130, places = [], index = [], fall = [], edge = G.userData.edge // The sea fills the back half and bends down at the edge.
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) { const a = Math.PI + (i / cols) * Math.PI, v = r / rows, e = edge(a), s = Math.min(1, v / 0.7), shore = 1 - (1 - s), x = Math.cos(a) * e * 1.012 * shore, z = Math.sin(a) * e * 1.012 * shore - 12 * (1 - shore), f = Math.max(0, (v - 0.7) / 0.3); places.push(x + Math.cos(a) * f * 4, 0.5 - f * f * 105 - f * 8, z + Math.sin(a) * f * 4); fall.push(f) }
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) { const a = r * (cols + 1) + i, b = a + cols + 1; index.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3)); g.setAttribute('fall', new THREE.Float32BufferAttribute(fall, 1)); g.setIndex(index)
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: water.uniforms, vertexShader: `attribute float fall; uniform float t; varying vec3 p; varying float f; varying vec3 w; ${waveGLSL} void main(){ vec3 q=position; q.y+=wave(q.xz,t)*(1.-fall); p=q; f=fall; w=(modelMatrix*vec4(q,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform float t; uniform vec3 sunWay,sky; varying vec3 p,w; varying float f; ${waveGLSL} float h(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*45758.5); } float n(vec2 q){ vec2 i=floor(q),k=fract(q); k=k*k*(3.-2.*k); return mix(mix(h(i),h(i+vec2(1,0)),k.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),k.x),k.y); }
      void main(){ float e=.35; float a=wave(p.xz,t)+.12*n(p.xz*1.4+t),b=wave(p.xz+vec2(e,0),t)+.12*n((p.xz+vec2(e,0))*1.4+t),c=wave(p.xz+vec2(0,e),t)+.12*n((p.xz+vec2(0,e))*1.4+t); vec3 N=normalize(vec3((a-b)/e,1.,(a-c)/e)),E=normalize(cameraPosition-w); float fr=pow(1.-max(0.,dot(N,E)),3.); float deep=smoothstep(4.,-46.,p.z); vec3 col=mix(vec3(.16,.72,.68),vec3(.02,.27,.46),deep); col=mix(col,sky,fr*.7); col+=vec3(1.,.82,.55)*pow(max(0.,dot(reflect(-sunWay,N),E)),140.)*2.2; float foam=smoothstep(.62,.9,n(p.xz*.35+vec2(t*.3,0))+.25*sin(p.z*.5+t*1.6)*smoothstep(-26.,-6.,p.z)); col=mix(col,vec3(1.),foam*.45*smoothstep(-40.,-2.,p.z)); float s=n(vec2(atan(p.x,p.z)*60.,p.y*.09+t*3.4))*.6+n(vec2(atan(p.x,p.z)*150.,p.y*.2+t*5.))*.4; col=mix(col,mix(vec3(.35,.78,.86),vec3(1.),s),smoothstep(0.,.05,f)); gl_FragColor=vec4(col,mix(.94,(1.-f)*(.35+s*.75),smoothstep(0.,.05,f))); }` })); m.renderOrder = 2; G.add(m) }

  // --- The sky, the clouds, and the road of light
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() }, sunWay: { value: V(0, 1, 0) }, stars: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: 'uniform vec3 top,mid,low,sunColor,sunWay; uniform float stars,t; varying vec3 d; float h(vec3 q){ return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5); } void main(){ vec3 n=normalize(d); vec3 c=mix(low,mid,smoothstep(-.12,.2,n.y)); c=mix(c,top,smoothstep(.12,.75,n.y)); float s=max(0.,dot(n,sunWay)); c+=sunColor*(pow(s,6.)*.28+pow(s,60.)*.5+smoothstep(.9992,.9996,s)*4.); vec3 q=n*150.,i=floor(q); float r=h(i); vec3 f=fract(q)-.5; float k=step(.985,r)*smoothstep(.28,.0,length(f)); c+=stars*k*(1.6+1.2*sin(t*4.+r*900.))*smoothstep(.0,.25,n.y); gl_FragColor=vec4(c,1.); }' })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky)
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xb9b2c4, roughness: 1, envMapIntensity: 0 }), puffs = [], haze = { value: new THREE.Color() }
  cloudMat.onBeforeCompile = (p) => { p.uniforms.haze = haze; p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 haze;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 1.6);\nnormal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .45));').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, haze, rim * .8);\n#include <opaque_fragment>') }
  const cloud = (x, y, z, s) => { for (let i = 0; i < 11; i++) { const a = rnd() * 6.283, d = rnd() * s * 1.5; puffs.push([x + Math.cos(a) * d * 1.6, y + rnd() * s * 0.35, z + Math.sin(a) * d, s * (0.95 - d / s * 0.4) * (0.7 + rnd() * 0.4)]) } }
  for (let i = 0; i < 330; i++) cloud(-900 + rnd() * 2300, -150 - rnd() * 55, -1500 + rnd() * 2100, 32 + rnd() * 42)
  for (let i = 0; i < 46; i++) { const x = -350 + rnd() * 1050, y = -20 + rnd() * 170, z = -950 + rnd() * 1050; if (Object.values(PLACES).every(([a, , b]) => Math.hypot(x - a, z - b) > 165) && Array.from({ length: 12 }, (_, i) => i / 11).every((v) => Math.hypot(x - mix(60, -260, v), y - mix(110, 235, v), z - mix(-330, 70, v)) > 130)) cloud(x, y, z, 8 + rnd() * 13) }
  const clouds = new THREE.InstancedMesh(blob(1, 4, 0.2, 0.62), cloudMat, puffs.length); puffs.forEach(([x, y, z, s], i) => clouds.setMatrixAt(i, new THREE.Matrix4().makeScale(s, s, s).setPosition(x, y, z))); clouds.frustumCulled = false; scene.add(clouds)

  const way = new THREE.CatmullRomCurve3([[-66, 0.35, 45], [-20, 0.35, 45], [30, 0.35, 45], [74, 0.35, 45], [112, 3, 38], [160, 20, 5], [208, 36, -70], [235, 46, -150], [268, 41, -192], [310, 40.35, -198], [360, 40.35, -198], [415, 40.6, -199], [470, 52, -235], [520, 80, -330], [530, 96, -440], [490, 92, -515], [440, 90.35, -523], [380, 90.35, -523], [320, 90.5, -524], [250, 96, -560], [190, 78, -604], [130, 61, -608], [80, 60.35, -608], [20, 60.35, -608], [-40, 60.6, -609], [-110, 72, -590], [-170, 105, -500], [-190, 140, -380]].map((p) => V(...p)), false, 'centripetal')
  way.arcLengthDivisions = 1200; const LONG = way.getLength()
  const roadUniforms = { t: { value: 0 }, head: { value: 0 }, power: { value: 1 } }
  { const n = 1800, places = [], uv = [], index = []; for (let i = 0; i <= n; i++) { const p = way.getPointAt(i / n), d = way.getTangentAt(i / n), side = d.clone().cross(V(0, 1, 0)).normalize(); for (const s of [-1, 1]) { places.push(p.x + side.x * s * 4.6, p.y, p.z + side.z * s * 4.6); uv.push((s + 1) / 2, i / n * LONG) } if (i < n) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index)
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: roadUniforms, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float t,head,power; varying vec2 u; void main(){ float left=head-u.y; float on=smoothstep(0.,22.,left); if(on<=0.) discard; float e=abs(u.x-.5)*2.; float edge=smoothstep(.86,.93,e); float dash=step(.5,fract(u.y/8.))*smoothstep(.055,.03,e); float run=pow(fract(u.y/46.-t*1.7),12.); float tip=smoothstep(22.,0.,left)*smoothstep(0.,3.,left); vec3 c=vec3(.16,.09,.2)+vec3(1.,.66,.2)*edge*(1.6+run*3.)+vec3(1.,.93,.75)*dash*1.7+vec3(1.,.75,.35)*(run*.35+tip*2.5); gl_FragColor=vec4(c*power,on*(edge>.1||dash>.1?1.:.8)); }' })); m.renderOrder = 3; scene.add(m) }

  // --- The auto with Aman, its sparks, and people who dance
  const auto = makeVehicle('auto'); setRider(auto.rider, looks.PEOPLE.find((p) => p.name === 'Santhosh').look ?? looks.PLAYER_LOOKS[2].look); auto.rider.visible = true
  auto.body.add(seatedPerson(0.62, 0.8, looks.PLAYER_LOOKS[2].look, { reach: false, feet: [[-0.12, -0.24, -0.5], [0.12, -0.24, -0.5]] }))
  const ride = new THREE.Group(); ride.scale.setScalar(2.4); ride.add(auto.root); scene.add(ride)
  const lamp = new THREE.PointLight(0xffd08a, 0, 60, 1.6); lamp.position.set(0, 1.6, -4); ride.add(lamp)
  const sparkCount = 900, sparkPoints = Array.from({ length: sparkCount }, () => V()), sparks = lights(sparkPoints, () => 0, (p, i) => [0xffc24d, 0xff7a3c, 0xfff0c0][i % 3], 420, scene), sparkRandom = sparkPoints.map(() => [rnd() - 0.5, rnd(), rnd() - 0.5, rnd()])
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }), 900), petalRandom = Array.from({ length: 900 }, (_, i) => { petals.setColorAt(i, new THREE.Color([0xff9a1f, 0xffc93c, 0xf2542d, 0xffffff][i % 4])); return [rnd(), rnd(), rnd(), rnd()] }); petals.frustumCulled = false; scene.add(petals)
  const cast = []; const dancer = (name, group, x, z, turn, s = 2.1) => { const p = new Person(looks.PEOPLE.find((q) => q.name === name).look); const hold = new THREE.Group(); hold.position.set(x, 0.1, z); hold.scale.setScalar(s); hold.add(p.root); group.add(hold); p.pose = 'dance'; cast.push({ p, turn, wait: cast.length * 0.37 }) }
  ;['Lakshmi', 'Kavya', 'Arjun', 'Priya', 'Chetan', 'Savitri', 'Nikhil', 'Ayesha', 'Manjunath', 'Deepa'].forEach((n, i) => dancer(n, M, -13.5 + (i % 5) * 6.7, 45 + Math.floor(i / 5) * 6.5, Math.PI + (i % 3 - 1) * 0.25))
  ;['Suresh', 'Kavya', 'Basavaraj', 'Ayesha'].forEach((n, i) => dancer(n, Hm, [-17, -13.5, 13.5, 17][i], 20 + (i % 2) * 3, Math.PI))
  ;['Priya', 'Arjun', 'Lakshmi', 'Chetan', 'Manjunath'].forEach((n, i) => dancer(n, G, -12 + i * 6, 42, Math.PI))

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W * sharp, H * sharp, { type: THREE.HalfFloatType, samples: 4 })); composer.setPixelRatio(1); composer.setSize(W * sharp, H * sharp)
  const bloom = new UnrealBloomPass(new THREE.Vector2(W * sharp, H * sharp), 0.6, 0.5, 1.7); composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass())

  const MOODS = {
    dusk: { top: 0x3b2a7a, mid: 0xe0668a, low: 0xffb36b, sun: 0xffb27a, way: [-0.75, 0.3, 0.55], power: 4.2, hemi: [0xf0b8d8, 0x9a6a70, 1.5], fog: 0xf0a08a, stars: 0.25, bloom: 0.45 },
    night: { top: 0x070a2c, mid: 0x24175a, low: 0x7a2c72, sun: 0x9fb0ff, way: [-0.4, 0.75, 0.5], power: 0.9, hemi: [0x5a62c0, 0x40284a, 0.9], fog: 0x2e1c58, stars: 1, bloom: 0.85 },
    gold: { top: 0x3f79b8, mid: 0xf7c98a, low: 0xff9d52, sun: 0xffc07a, way: [-0.62, 0.34, -0.3], power: 4.6, hemi: [0xffdcb0, 0xb87848, 1.5], fog: 0xf7b27a, stars: 0, bloom: 0.5 },
    sea: { top: 0x1f6fc4, mid: 0x8fdcea, low: 0xf3cfae, sun: 0xfff0d0, way: [0.55, 0.62, 0.35], power: 4, hemi: [0xd6f2ff, 0xd8b890, 1.5], fog: 0x8cc4d4, stars: 0, bloom: 0.35 },
    violet: { top: 0x120c40, mid: 0x7a3aa0, low: 0xe0607c, sun: 0xffa880, way: [-0.7, 0.32, 0.5], power: 3.2, hemi: [0xb8a0ff, 0x80507a, 1.4], fog: 0xa0569a, stars: 0.9, bloom: 0.75 },
  }
  function mood(name, focus) { const m = MOODS[name], u = sky.material.uniforms, dir = V(...m.way).normalize(); u.top.value.set(m.top); u.mid.value.set(m.mid); u.low.value.set(m.low); u.sunColor.value.set(m.sun).multiplyScalar(name === 'night' ? 0.12 : 1); u.sunWay.value.copy(dir); u.stars.value = m.stars; sun.color.set(m.sun); sun.intensity = m.power * 0.62; sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(dir, 320); hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2] * 0.62; scene.fog.color.set(m.fog); bloom.strength = m.bloom; cloudMat.emissive.set(m.fog); haze.value.set(m.fog).multiplyScalar(name === 'night' ? 0.8 : 1.05); cloudMat.emissiveIntensity = name === 'night' ? 0.05 : 0.1; water.uniforms.sunWay.value.copy(dir); water.uniforms.sky.value.set(m.mid) }

  const near = (point) => { let best = 0, far = 1e9; for (let i = 0; i <= 1200; i++) { const d = way.getPointAt(i / 1200).distanceTo(point); if (d < far) { far = d; best = i / 1200 } } return best * LONG }
  const at = { B: near(V(0, 0.3, 45)), edge: near(V(80, 0.3, 45)), M: near(V(330, 40.3, -198)), H: near(V(400, 90.3, -523)), G: near(V(60, 60.3, -608)) }
  const local = (c, x, y, z) => V(PLACES[c][0] + x, PLACES[c][1] + y, PLACES[c][2] + z)
  const lerp = (a, b, v) => a.clone().lerp(b, v)
  // Each shot: where the auto is (metres along the road), the light, and the camera, for s seconds from its start.
  const shots = {
    go: { mood: 'dusk', focus: 'B', auto: (s) => mix(at.B - 58, at.B + 190, (s / 4.5) ** 1.75), cam: (s, p, d) => { const v = ease(s / 4.5), side = d.clone().cross(V(0, 1, 0)); return [p.clone().addScaledVector(d, mix(17, -25, v)).addScaledVector(side, mix(15, 9, v)).add(V(0, mix(3.2, 9, v), 0)), p.clone().addScaledVector(d, mix(0, 16, v)).add(V(0, 3.5, 0)), mix(42, 62, v)] } },
    fly: { mood: 'dusk', focus: 'M', auto: (s) => at.edge + 90 + s * 62, cam: (s, p, d) => { const a = mix(2.4, 0.35, ease(s / 3)), side = d.clone().cross(V(0, 1, 0)); return [p.clone().addScaledVector(d, -Math.cos(a) * 22).addScaledVector(side, -Math.sin(a) * 22).add(V(0, mix(1, 9, s / 3), 0)), p.clone().add(V(0, 3, 0)).addScaledVector(d, 6), 58] } },
    mysuru: { mood: 'night', focus: 'M', auto: (s) => mix(at.M - 95, at.M + 78, out(s / 8)), cam: (s) => s < 3.6 ? [lerp(local('M', -30, 7, 86), local('M', 0, 13, 97), ease(s / 3.6)), local('M', 0, 24, 0), 52] : [lerp(local('M', 62, 12, 78), local('M', -34, 54, 122), ease((s - 3.6) / 4.4)), lerp(local('M', 0, 18, 8), local('M', 0, 46, 0), ease((s - 3.6) / 4.4)), 56] },
    hampi: { mood: 'gold', focus: 'H', auto: (s) => mix(at.H - 100, at.H + 55, out(s / 8)), cam: (s) => { const a = mix(-0.36, 0.3, ease(s / 8)), r = mix(44, 62, ease(s / 8)); return [local('H', Math.sin(a) * r, mix(5, 17, ease(s / 8)), Math.cos(a) * r), local('H', 0, mix(13, 17, s / 8), 0), 52] } },
    mangaluru: { mood: 'sea', focus: 'G', auto: (s) => mix(at.G - 120, at.G + 70, out(s / 8)), cam: (s) => s < 3.4 ? [lerp(local('G', 40, 4, -66), local('G', 14, 9, -76), ease(s / 3.4)), local('G', -26, 14, -6), 52] : [lerp(local('G', 60, 26, -118), local('G', -60, 62, -165), ease((s - 3.4) / 4.6)), local('G', -8, 0, -26), 54] },
    all: { mood: 'violet', focus: 'M', whole: true, auto: (s) => mix(at.G + 100, at.G + 330, s / 5), cam: (s) => { const v = out(s / 5.2); return [lerp(V(-60, 110, -330), V(-215, 215, 40), v), lerp(V(60, 65, -560), V(205, 95, -350), v), mix(60, 54, v)] } },
    look: { mood: 'dusk', focus: 'B', auto: () => at.B, cam: (s, p) => [p.clone().add(V(7, 5, 5)), p.clone().add(V(0, 2.6, 1)), 40] },
    behind: { mood: 'violet', focus: 'M', whole: true, auto: () => LONG - 5, cam: (s) => [V(-215 - s * 5, 215 + s * 3, 40 + s * 4), V(205, 95, -350), 54] },
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler()
  let last = null, before = 0
  function draw(name, s, clock) {
    const shot = shots[name], dt = last === name ? Math.max(0, s - before) : 1 / 30; last = name; before = s
    mood(shot.mood, V(...PLACES[shot.focus]))
    const whole = !!shot.whole, far = 1500; scene.fog.near = whole ? 900 : 380; scene.fog.far = whole ? 2300 : far
    const u = clamp(shot.auto(s), 1, LONG - 1) / LONG, p = way.getPointAt(u), d = way.getTangentAt(u), ahead = way.getTangentAt(Math.min(1, u + 12 / LONG))
    ride.position.copy(p); ride.rotation.set(0, 0, 0); ride.rotation.order = 'YXZ'; ride.rotation.y = Math.atan2(-d.x, -d.z); ride.rotation.x = Math.asin(clamp(d.y, -1, 1)); let bend = Math.atan2(-ahead.x, -ahead.z) - ride.rotation.y; bend = Math.atan2(Math.sin(bend), Math.cos(bend)); ride.rotation.z = clamp(bend * 0.9, -0.35, 0.35); ride.position.y += Math.abs(Math.sin(clock * 9)) * 0.06
    for (const w of auto.wheels) w.rotation.x = -u * LONG / (auto.wheelRadius * 2.4)
    lamp.intensity = shot.mood === 'night' || whole ? 9 : 0
    roadUniforms.t.value = clock; roadUniforms.head.value = u * LONG + (name === 'behind' ? 40 : 75); roadUniforms.power.value = shot.mood === 'night' || whole ? 1 : 1.25
    // Sparks fly from the wheels and stay in the air for a moment.
    const sp = sparks.geometry.attributes.position; for (let i = 0; i < sparkCount; i++) { const [a, b, c, q] = sparkRandom[i], age = ((clock * 0.9 + q) % 1), back = age * 26, uu = clamp(u * LONG - back - 2, 0, LONG) / LONG, w = way.getPointAt(uu); sp.setXYZ(i, w.x + a * (3 + age * 9), w.y + 0.5 + b * 5 * age + age * 1.5, w.z + c * (3 + age * 9)) } sp.needsUpdate = true; sparks.material.uniforms.on.value = 1; sparks.material.uniforms.t.value = clock; sparks.material.uniforms.size.value = 300 * H * sharp / 1080
    // Mysuru
    const party = name === 'mysuru' ? s : whole ? 9 : -1; bulbLights.material.uniforms.on.value = party < 0 ? 0 : clamp((party - 0.9) / 2.1, 0, 1) * 1.6; bulbLights.material.uniforms.t.value = clock; windows.color.setRGB(1.5, 0.62, 0.16).multiplyScalar(party < 0 ? 0.12 : 0.06 + 0.94 * ease((party - 1) / 2)); windowsGlow.intensity = party < 0 ? 0 : 95 * ease((party - 1) / 2)
    for (const b of bursts) { const wait = whole ? s - b.start * 0.5 + 1.2 : s - b.start, age = whole ? ((wait % 3.2) + 3.2) % 3.2 : wait, show = (name === 'mysuru' || whole) && age > 0 && age < 1.9; b.m.visible = show; if (!show) continue; const r = b.size * (1 - Math.exp(-age * 3.2)), q = b.m.geometry.attributes.position; b.way.forEach((v, i) => q.setXYZ(i, b.at.x + v.x * r, b.at.y + v.y * r - age * age * 5, b.at.z + v.z * r)); q.needsUpdate = true; b.m.material.uniforms.on.value = 1; b.m.material.uniforms.t.value = clock; b.m.material.uniforms.size.value = 1900 * H * sharp / 1080 * (0.12 + 0.88 * ease(age / 0.45)) * Math.max(0, 1 - (age / 1.9) ** 2) }
    // Hampi
    const time = name === 'hampi' ? s : 99; for (const x of stones) { const v = ease((time - 0.35 - x.order * 1.25) / 1.35), hover = Math.sin(clock * 1.4 + x.order * 20) * 1.2; x.g.position.copy(x.from).add(V(0, hover, 0)).lerp(x.home, v); const left = 1 - v; x.g.rotation.set(x.spin.x * left, x.spin.y * left, x.spin.z * left + (x.wheel ? -Math.max(0, time < 90 ? time - 4.6 : 0) * 0.8 : 0)) } heart.intensity = 30 * ease((time - 4) / 1.2)
    // Mangaluru
    water.uniforms.t.value = clock; beam.rotation.y = clock * 0.9; boats.forEach((b, i) => { const { x, z } = b.position, t = clock; b.position.y = 0.55 + 0.42 * Math.sin(x * 0.16 + t * 1.3) + 0.34 * Math.sin(z * 0.21 - t * 1.1 + x * 0.07); b.rotation.z = Math.sin(t * 1.3 + i) * 0.07; b.rotation.x = Math.sin(t * 1.1 + i * 2) * 0.09 })
    // Flowers fall where people dance.
    const spot = { mysuru: 'M', hampi: 'H', mangaluru: 'G' }[name]; petals.visible = !!spot; petals.material.emissiveIntensity = name === 'mysuru' ? 0.12 : 0; if (spot) petalRandom.forEach(([a, b, c, q], i) => { const y = 60 * (1 - ((q + clock * (0.05 + b * 0.05)) % 1)); E.set(clock * 2 + q * 40, clock * 1.4 + a * 30, b * 9); M4.compose(local(spot, (a - 0.5) * 130 + Math.sin(clock + q * 30) * 2.5, y, (c - 0.5) * 120 + 20), Q.setFromEuler(E), V(1, 1, 1)); petals.setMatrixAt(i, M4) }); petals.instanceMatrix.needsUpdate = true
    for (const { p: who, turn, wait } of cast) who.draw(0, 0, 0, turn, 0, Math.max(dt, 0.001) + (dt > 0.03 && wait && !who.begun ? ((who.begun = true), wait) : 0))
    const [from, to, wide] = shot.cam(s, p, d); camera.position.copy(from); camera.up.set(0, 1, 0); camera.lookAt(to); camera.fov = wide; camera.updateProjectionMatrix(); sky.position.copy(camera.position); sky.material.uniforms.t.value = clock
    composer.render()
    return renderer.domElement.toDataURL('image/jpeg', 0.95).slice(23)
  }
  draw('go', 0, 0); for (let i = 0; i < 60; i++) { if (cast.every(({ p }) => p.root.children.length)) break; await new Promise((r) => setTimeout(r, 250)) }
  return { draw, shots }
}
