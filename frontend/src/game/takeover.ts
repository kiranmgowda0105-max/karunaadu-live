import type { Obstacle } from './collisions.ts'
import { claimOf, placeToStepOut, type Claim, type Garage } from './garage.ts'
import type { Crowd, Member } from './people/crowd.ts'
import { onFootpath } from './people/footpaths.ts'
import type { StreetVoices } from './fun/streetVoices.ts'
import type { Mover, Traffic } from './traffic.ts'
import type { Vehicle } from './vehicles/index.ts'
import type { City } from './world/index.ts'
import { nearestRoad } from './world/network.ts'
import { groundHeight } from './world/plan.ts'

/** Vehicles in traffic keep their distance from the footpath, so you can call them from a little further away. */
const CALL_REACH = 5.5
const PARKED_REACH = 1.9
/** Too far away to get in when it is finally ready. */
const LEFT_BEHIND = 9
/** What drivers say while they get out. They are in kannada-lines.json. */
const LINES = { man: ['driver-careful', 'driver-petrol', 'driver-brake', 'driver-tea', 'driver-back'], woman: ['driver-scratch', 'driver-late'] }

type Choice = { claim: Claim; gap: number; vehicle: Vehicle | null; mover: Mover | null }
type Going = { choice: Choice; stage: 'asking' | 'stopping' | 'leaving'; wait: number; vehicle: Vehicle | null; cancelled: boolean }
type Parts = {
  traffic: Traffic; garage: Garage; crowd: Crowd; voices: StreetVoices; city: City
  solidsNear: (x: number, z: number, except?: Vehicle) => Obstacle[]
  /** The server says who gets it. */
  ask: (claim: Claim) => Promise<boolean>
  /** Tells everyone that it stands free again. */
  giveBack: (claim: Claim) => void
}

/** Getting into any vehicle: ask the server, let it stop, and let its driver step out and walk to the footpath. */
export class Takeover {
  private going: Going | null = null
  private readonly out: { who: Member; seconds: number }[] = []
  private readonly parts: Parts
  private turn = Math.floor(Math.random() * 5)

  constructor(parts: Parts) {
    this.parts = parts
  }

  get busy() {
    return this.going !== null
  }

  /** The vehicle the player would get into now. */
  nearest(x: number, z: number): Choice | null {
    const { traffic, garage, city } = this.parts
    const mine = garage.within(x, z, PARKED_REACH)
    let best: Choice | null = mine && { claim: claimOf(mine.vehicle), gap: mine.gap, vehicle: mine.vehicle, mover: null }
    for (const { take: _, ...claim } of city.parked.values()) {
      const gap = Math.hypot(claim.x - x, claim.z - z) - 0.4
      if (gap < (best?.gap ?? PARKED_REACH)) best = { claim, gap, vehicle: null, mover: null }
    }
    if (best) return best
    const moving = traffic.within(x, z, CALL_REACH)
    if (!moving) return null
    const { mover, gap } = moving
    return { claim: { id: '', kind: mover.kind, paint: mover.paint, ...mover.spot }, gap, vehicle: null, mover }
  }

  start(x: number, z: number) {
    if (this.going) return
    const choice = this.nearest(x, z)
    if (!choice) return
    const { claim, mover } = choice
    if (mover) {
      mover.held = true
      claim.id = `t${crypto.getRandomValues(new Uint32Array(2)).join('')}`
    }
    const going: Going = { choice, stage: 'asking', wait: 0, vehicle: null, cancelled: false }
    this.going = going
    void this.parts.ask(claim).then((yes) => {
      if (yes && going.cancelled) return this.parts.giveBack(claim)
      if (yes) going.stage = 'stopping'
      else {
        if (mover) mover.held = false
        if (this.going === going) this.going = null
      }
    })
  }

  /** The player jumped somewhere else. */
  cancel() {
    const { going } = this
    if (!going) return
    this.going = null
    going.cancelled = true
    if (going.choice.mover && !going.vehicle) going.choice.mover.held = false
    if (going.stage !== 'asking') this.parts.giveBack(going.vehicle ? claimOf(going.vehicle) : going.choice.claim)
  }

  /** Gives the vehicle when the player may get in. */
  update(dt: number, player: { x: number; z: number; heading: number }): Vehicle | null {
    this.sendHome(dt)
    const { going, parts } = this
    if (!going || going.stage === 'asking') return null
    const { mover, claim } = going.choice
    if (going.stage === 'stopping') {
      if (mover && mover.speed > 0.1) return null
      if (mover) Object.assign(claim, mover.spot)
      parts.city.takeParked(claim.id)
      const parked = going.choice.vehicle && parts.garage.find(claim.id)
      going.vehicle = parked || parts.garage.build(claim, groundHeight(claim.x, claim.z))
      going.stage = 'leaving'
      going.wait = 0
      if (mover) {
        parts.traffic.takeOut(mover)
        this.stepOut(going.vehicle, mover, player)
        going.wait = 1.5
      }
    }
    going.wait -= dt
    if (going.wait > 0) return null
    this.going = null
    const { vehicle } = going
    if (Math.hypot(vehicle!.car.x - player.x, vehicle!.car.z - player.z) < LEFT_BEHIND) return vehicle
    parts.giveBack(claimOf(vehicle!))
    return null
  }

  /** The driver gets out by their own choice, on the side of the footpath, and walks over to it. */
  private stepOut(vehicle: Vehicle, { driver }: Mover, player: { x: number; z: number; heading: number }) {
    const { crowd, voices, solidsNear } = this.parts
    const { car } = vehicle
    const spot = placeToStepOut(vehicle, solidsNear(car.x, car.z, vehicle), groundHeight, 'left') ?? { x: car.x, z: car.z }
    const road = nearestRoad(spot.x, spot.z)
    if (!road) return
    const side = (spot.x - road.x) * road.dz - (spot.z - road.z) * road.dx > 0 ? 1 : -1
    const to = onFootpath({ edge: road.edge, side, forward: true }, road.along + 1.5, 1.3)
    const goal = { x: to.x, z: to.z, heading: Math.atan2(to.x - car.x, to.z - car.z), pace: 1.3, pose: 'talk' as const, onRoad: true }
    const who = crowd.enter(driver, spot, goal)
    if (!who) return
    this.out.push({ who, seconds: 0 })
    const lines = driver.look.female ? LINES.woman : LINES.man
    voices.say(who, lines[this.turn++ % lines.length], player)
  }

  /** After a while on the footpath they are part of the crowd again. */
  private sendHome(dt: number) {
    for (const each of [...this.out]) {
      each.seconds += dt
      const { who } = each
      if (who.guide && Math.hypot(who.guide.x - who.x, who.guide.z - who.z) < 0.6) who.guide.onRoad = false
      if (each.seconds < 14 && who.guide) continue
      if (who.guide) this.parts.crowd.release(who)
      this.out.splice(this.out.indexOf(each), 1)
    }
  }
}
