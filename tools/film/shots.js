// The shots of the film. Every position is in metres; t is the second inside the shot.
window.makeShots = (S) => {
  const { at, spot, lookAt, ease, mix, hire, go, park, aman, pose, keepClear, kerb, passers, chat, ride, g } = S
  const arrive = async (place, clear = 0) => { g.setLook(2); g.teleport(place); await S.settle(70); if (clear) keepClear(place, clear) }

  // The street corner of the first and the last scene: shops on the left, an auto at the kerb.
  const corner = () => kerb('koramangala', 6.4)
  const street = () => {
    const k = corner(), side = (ahead, right) => spot(k, ahead, right)
    const auto = park('auto', { ...spot(k, 3.4, 0.95), heading: k.heading })
    const me = spot(k, 0, -1.5)
    const driver = hire('Santhosh', { ...spot(k, 1.9, -0.75), heading: 0 }, 'rest')
    driver.guide.heading = lookAt(driver.guide, me)
    chat(['Kavya', 'Nikhil', 'Meghana'], side(5.4, -4.6), 0.4)
    chat(['Basavaraj', 'Joseph'], side(-3.4, -4.4), 1.2)
    passers([['Lakshmi', side(-9, -3.1), side(9, -3.1)], ['Suresh', side(8.5, -3.7), side(-9, -3.6), 1.25], ['Chetan', side(-13, -3.4), side(6, -3.4), 1.35], ['Priya', side(13, -2.9), side(-7, -3), 1.2]])
    return { k, auto, me, driver }
  }

  return {
    lost: { seconds: 5, seed: 21, async setup() {
      await arrive(corner(), 14)
      const { k, me, driver } = street()
      aman({ ...me, heading: k.heading - 1.2 }); g.person.again('confused')
      const middle = spot(k, 0.9, -1.2)
      return { warm: 40, each(t) { pose(driver, t > 0.5 && t < 2.6 ? 'talk' : 'listen'); keepClear(middle, 3) },
        cam: (t) => [at(k, mix(-1.6, -0.6, ease(t / 5)), mix(6.2, 5.0, ease(t / 5)), 1.75), at(k, 0.9, -1.4, 1.25), 42] }
    } },
    oota: { seconds: 5, seed: 22, async setup() {
      await arrive(corner(), 14)
      const { k, me, driver } = street()
      driver.guide && go(driver, spot(k, 2.7, -0.6, 0.6)); Object.assign(driver, spot(k, 2.7, -0.6, 0.6))
      const aunty = hire('Savitri', spot(k, 1.3, -1.85), 'rest')
      aunty.guide.heading = lookAt(aunty.guide, me)
      aman({ ...me, heading: lookAt(me, aunty.guide) - 0.35 })
      return { warm: 40, each(t) { pose(aunty, t > 0.3 && t < 1.7 ? 'talk' : 'listen'); pose('aman', t > 2.3 && t < 3.7 ? 'talk' : 'rest') },
        cam: (t) => [at(k, mix(0.2, 0.35, t / 5), mix(2.3, 2.0, t / 5), 1.62), at(k, 0.68, -1.6, 1.36), 40] }
    } },
    title: { seconds: 6, seed: 23, async setup() {
      await arrive({ x: 14, z: -30, heading: 0.2 })
      return { aman: false, warm: 60, cam: (t) => { const e = 1 - (1 - Math.min(1, t / 7)) ** 2; return [[mix(20, 34, e), mix(5, 38, e), mix(-28, 26, e)], [-22, mix(14, 13, e), -141], 48] } }
    } },
    vidhana: { seconds: 4, seed: 24, async setup() {
      const from = { x: 31, z: -25 }, to = { x: 6, z: -49 }, h = lookAt(from, to), s = { ...from, heading: h }
      await arrive(s)
      aman({ ...s }, 1.35)
      passers([['Ramaiah', spot(s, 14, -0.7), spot(s, -6, -0.7), 0.9], ['Ayesha', spot(s, 15, 0.8), spot(s, -8, 0.8), 1.2], ['Lakshmi', spot(s, 15.9, 0.9), spot(s, -8, 0.9), 1.2]])
      return { warm: 25, each(t) { aman(spot(s, t * 1.35, 0), 1.35) }, cam: (t) => [at(s, t * 1.35 - mix(4.6, 5.4, t / 4), -1.1, 1.9), at(s, t * 1.35 + 10, 3.6, 4.2), 50] }
    } },
    bike: { seconds: 4, seed: 25, async setup() {
      const from = spot(S.area('indiranagar'), 16, 0); await arrive(from)
      const bike = ride('bike', from, 1); g.backpack.removeFromParent()
      return { warm: 12, each() { g.input.throttle = 1 }, cam: (t) => { const c = bike.car, s = { x: c.x, z: c.z, heading: from.heading }; const a = mix(-1.0, -1.75, ease(t / 4)); return [[s.x - Math.sin(s.heading + a) * 4.6, 1.5, s.z - Math.cos(s.heading + a) * 4.6], at(s, 0.3, 0, 1), 46] } }
    } },
    auto: { seconds: 4, seed: 26, async setup() {
      const from = spot(S.area('koramangala'), 6, 0); await arrive(from)
      const auto = ride('auto', from)
      return { warm: 12, each() { g.input.throttle = 1 }, cam: (t) => { const c = auto.car, s = { x: c.x, z: c.z, heading: from.heading }; const a = mix(-0.75, -0.35, ease(t / 4)); return [[s.x - Math.sin(s.heading + a) * 6.2, mix(1.5, 1.8, t / 4), s.z - Math.cos(s.heading + a) * 6.2], at(s, 0.2, 0, 1.05), 46] } }
    } },
    end: { seconds: 6, seed: 28, async setup() {
      await arrive(corner(), 14)
      const { k, me, driver } = street()
      aman({ ...me, heading: lookAt(me, driver.guide) })
      return { warm: 40, each(t) { pose('aman', t > 0.4 && t < 2.6 ? 'talk' : 'rest'); pose(driver, t > 2.9 && t < 4.5 ? 'talk' : t >= 4.5 ? 'wave' : 'listen'); keepClear(spot(k, 1, -1.2), 3) },
        cam: (t) => [at(k, mix(-0.9, -0.2, ease(t / 6)), mix(3.9, 3.4, ease(t / 6)), 1.65), at(k, 1.1, -1.3, 1.25), 42] }
    } },
    ...Object.fromEntries([['cricket', 'centre', 10, 31, -0.45], ['wedding', 'centre', 8, 32, Math.PI], ['tea', 'mgroad', 5.6, 33, Math.PI - 1.05], ['cow', 'koramangala', 6.4, 34, Math.PI]].map(([kind, area, far, seed, turn]) => [kind, { seconds: 3, seed, async setup() {
      g.setLook(2); g.jumpTo(area); await S.settle(60)
      let scene = null
      for (let i = 0; i < 40 && !scene; i++) scene = g.scenes.start(kind, g.place)
      if (!scene) throw new Error('No room for ' + kind)
      const { x, z, heading } = scene.centre, base = heading + turn
      aman({ x: x + Math.sin(base) * far, z: z + Math.cos(base) * far, heading: base })
      return { aman: false, warm: 190, cam: (t) => { const a = base + mix(-0.2, 0.12, t / 3); return [[x + Math.sin(a) * far, 1.9, z + Math.cos(a) * far], [x, 1.15, z], 46] } }
    } }])),
    shops: { seconds: 3.5, seed: 37, async setup() {
      await arrive(kerb('koramangala', -2), 5)
      const s = spot(kerb('koramangala', 0), 3.4, -1.7)
      passers([['Kamalamma', spot(s, 13, -1.1), spot(s, -4, -1.1), 0.9], ['Arjun', spot(s, 9, -0.9), spot(s, -8, -0.9), 1.25], ['Deepa', spot(s, -3.5, -0.9), spot(s, 14, -0.9), 1.2]])
      return { warm: 25, each(t) { aman(spot(s, t * 1.2, 0), 1.2) }, cam: (t) => [at(s, t * 1.2 + 4.3, 2.7, 1.65), at(s, t * 1.2 + 0.6, -0.4, 1.35), 46] }
    } },
    metro: { seconds: 3.5, seed: 35, async setup() {
      const road = S.nearestRoad(706, 47); let heading = Math.atan2(-road.dx, -road.dz); if (-Math.sin(heading) < 0) heading += Math.PI
      const s = spot({ x: road.x, z: road.z, heading }, 5.2, road.edge.half + 4.2)
      await arrive(s, 6)
      passers([['Suresh', spot(s, 14, 0.8), spot(s, -6, 0.8), 1.25], ['Priya', spot(s, 19, -0.3), spot(s, -5, -0.4), 1.2]])
      return { warm: 25, each(t) { aman(spot(s, t * 1.35, 0), 1.35) }, cam: (t) => [at(s, t * 1.35 - 5, 1.0, 2.0), at(s, t * 1.35 + 20, -5.5, 5.6), 54] }
    } },
    back: { seconds: 13, seed: 36, async setup() {
      await arrive({ x: 1040, z: 715, heading: Math.PI })
      return { aman: false, cam: (t) => [[mix(1040, 1036, t / 13), 13, mix(690, 712, t / 13)], [1038, 2, 790], 50] }
    } },
  }
}
