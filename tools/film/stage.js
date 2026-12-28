// Runs inside the page. Each shot is a small script: who stands where, what they do at which second, and where the camera is.
window.film = (() => {
  const g = window.cityGame
  const STEP = 1 / 30
  let clock = 1e6, t = 0, shot = null, cam = null
  let cast = [], built = [], X
  const ease = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v) }
  const mix = (a, b, v) => a + (b - a) * v
  /** A point seen from a place: metres ahead, metres to the right, metres up. */
  const at = (s, ahead, right, up = 0) => [s.x - Math.sin(s.heading) * ahead + Math.cos(s.heading) * right, up, s.z - Math.cos(s.heading) * ahead - Math.sin(s.heading) * right]
  const spot = (s, ahead, right, turn = 0) => { const [x, , z] = at(s, ahead, right); return { x, z, heading: s.heading + turn } }
  const lookAt = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)
  const pause = (ms) => new Promise((done) => setTimeout(done, ms))

  const director = {
    silent: true, said: [],
    update(dt) { if (shot?.each) shot.each(t, dt); const walker = g.vehicle?.car ?? g.walker; g.before = { x: walker.x, y: walker.y, z: walker.z, heading: walker.heading } },
    aim(camera) {
      if (!cam) return
      const [from, to, wide = 40] = cam(t)
      camera.position.set(...from); camera.lookAt(...to); camera.fov = wide; camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    },
  }

  function frame() { clock += STEP * 1000; g.frame(clock); }
  /** Lets models load and people settle, while the clock of the shot stands still. */
  async function settle(frames, ms = 12) { for (let i = 0; i < frames; i++) { frame(); await pause(ms) } }

  function hire(name, place, pose = 'rest', pace = 1.2) {
    const who = X.everyone.find((each) => each.name === name)
    if (!who) throw new Error('Nobody is called ' + name)
    const me = g.crowd.hire(who, { ...place, pace, pose, onRoad: false })
    cast.push(me)
    return me
  }
  const go = (me, place, pace = 1.2) => Object.assign(me.guide, place, { pace })
  function park(kind, place, paint = 0, look = null) {
    const made = g.garage.build({ id: 'film-' + built.length, kind, paint, ...place }, X.ground(place.x, place.z))
    made.model.rider.visible = look !== null
    if (look) X.setRider(made.model.rider, look)
    built.push(made)
    return made
  }
  /** Aman stands or walks here. */
  function aman(place, speed = 0) { Object.assign(g.walker, place, { y: g.floorAt(place.x, place.z, 0.3), speed, fall: 0 }); g.height = g.walker.y }
  const pose = (me, next) => { const person = me === 'aman' ? g.person : me.person; if (person.pose !== next) person.pose = next }
  /** Nobody of the crowd walks into this circle. */
  function keepClear(place, r) { for (const me of g.crowd.members) if (me.job !== 'actor' && Math.hypot(me.x - place.x, me.z - place.z) < r) { me.hidden = true; me.person.root.visible = false } }
  /** The left edge of the road in an area, some metres further on. Minus right is towards the buildings. */
  function kerb(area, ahead) {
    const from = X.areas.find((each) => each.id === area).arrive
    const p = spot(from, ahead, 0), road = X.nearestRoad(p.x, p.z)
    let heading = Math.atan2(-road.dx, -road.dz)
    if (Math.cos(heading - from.heading) < 0) heading += Math.PI
    return spot({ x: road.x, z: road.z, heading }, 0, -road.edge.half)
  }
  /** A line of people of the street who walk past, each to the other end. */
  function passers(list, pace = 1.15) { return list.map(([name, from, to, speed = pace]) => { const me = hire(name, { ...from, heading: lookAt(from, to) }, 'rest', speed); go(me, { ...to, heading: lookAt(from, to) }, speed); return me }) }
  function chat(names, middle, turn = 0) { return names.map((name, i) => { const a = turn + (i / names.length) * Math.PI * 2, p = { x: middle.x + Math.sin(a) * 0.62, z: middle.z + Math.cos(a) * 0.62 }; return hire(name, { ...p, heading: lookAt(p, middle) }, i % 2 ? 'listen' : 'talk') }) }
  function ride(kind, place, paint = 0) { const made = park(kind, place, paint); g.getIn(made); made.moveTo({ ...place, y: X.ground(place.x, place.z) }); return made }
  const setup = { kerb, passers, chat, ride, g, at, spot, lookAt, ease, mix, hire, go, park, aman, pose, keepClear, pause, settle }

  async function evening() {
    const { sky, THREE } = X
    X.sun.set(-0.82, 0.36, 0.5).normalize()
    g.sun.color.set(0xffb26b)
    g.sun.intensity = 4.6
    g.scene.traverse((o) => { if (o.isHemisphereLight) { o.color.set(0xd9c4d6); o.groundColor.set(0xa07a62); o.intensity = 1.55 } })
    g.scene.fog.color.set(0xe3b996)
    g.scene.fog.near *= 1.3
    const { uniforms } = g.backdrop.sky.material
    // The warm haze reaches higher than in the game.
    g.backdrop.sky.material.fragmentShader = g.backdrop.sky.material.fragmentShader.replace('smoothstep(0.0, 0.26, d.y) * 0.94', 'smoothstep(0.0, 0.62, d.y) * 0.86')
    g.backdrop.sky.material.needsUpdate = true
    uniforms.haze.value.setRGB(0.93, 0.69, 0.53)
    for (const part of g.backdrop.group.children) if (part.isInstancedMesh) part.material.color.set(0xf3c4a4)
    g.showWeather = () => {}
    g.renderer.toneMappingExposure = 0.86
  }

  return {
    setup,
    async open(sharp = 1) {
      const [plan, looks, model, sky, net, paths, driving] = await Promise.all(['world/plan', 'people/looks', 'vehicles/model', 'world/sky', 'world/network', 'people/footpaths', 'driving'].map((name) => import(`/src/game/${name}.ts`)))
      X = { ground: plan.groundHeight, areas: plan.AREAS, stopOnRoad: plan.stopOnRoad, everyone: [...looks.PEOPLE, ...looks.SHOPKEEPERS], looks: looks.PLAYER_LOOKS, setRider: model.setRider, sun: sky.SUN_DIRECTION, nearestRoad: net.nearestRoad, paths, VEHICLES: driving.VEHICLES }
      Object.assign(setup, X)
      setup.area = (id) => X.areas.find((each) => each.id === id).arrive
      window.film.shots = window.makeShots(setup)
      g.renderer.setAnimationLoop(null)
      g.film?.stop(); g.film = director
      g.keepSmooth = () => {}
      g.quality.shadowEvery = g.shadowEvery = 1
      g.setSharpness(sharp)
      for (const each of document.querySelectorAll('.film-black,.film-list,.film-title,.overhead')) each.style.display = 'none'
      await evening()
    },
    async start(name) {
      for (const me of cast) g.crowd.removeActor(me)
      for (const { id } of built) g.garage.remove(id)
      cast = []; built = []; cam = null; shot = null; t = 0
      if (g.vehicle) g.getOut(true)
      g.scenes.clear(); g.input.throttle = g.input.steer = 0
      g.person.pose = 'rest'
      clock = 1e6; g.lastTime = clock; g.unusedTime = 0
      const made = window.film.shots[name]
      // He puts the bag on once, while he stands still.
      g.setLook(2)
      if (g.wearer !== g.person) { g.walker.speed = 0; g.person.root.visible = true; await settle(45); g.backpack = (await import('/src/game/film/backpack.ts')).wearBackpack(g.person.root); g.wearer = g.person; if (!g.backpack) throw new Error('Aman was not loaded yet') }
      window.reseed(made.seed ?? 11)
      const ready = await made.setup()
      // Vehicles that wait for players would stand in the way.
      for (const { id } of g.garage.claims()) if (id.startsWith('w-')) g.garage.remove(id)
      cam = ready.cam
      g.person.root.visible = ready.aman !== false && !g.vehicle
      await settle(ready.warm ?? 50)
      shot = ready
      await settle(0)
      t = 0
      return made.seconds
    },
    /** Moves on and gives the picture. */
    next(steps = 1) {
      for (let i = 0; i < steps; i++) { if (!shot.aman && shot.aman === false) g.person.root.visible = false; frame(); t += STEP }
      return g.renderer.domElement.toDataURL('image/jpeg', 0.95).slice(23)
    },
    async jumpTo(seconds) {
      while (t < seconds - STEP) { frame(); t += STEP; if (Math.round(t * 30) % 6 === 0) await pause(1) }
      return window.film.next(1)
    },
  }
})()
