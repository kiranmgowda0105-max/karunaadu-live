import type { PlayerCard, SharedVehicle, SpotList } from './messages.ts'
import type { Language } from '../text/languages.ts'
import { SpotTrack } from './spotTrack.ts'

/** Words shown over someone's head. big is in the reader's own language. */
export type Bubble = { big: string; small: string; until: number; waiting: boolean }

export type Other = {
  id: string
  name: string
  language: Language
  look: number
  busy: boolean
  away: boolean
  mode: SpotList[5]
  vehicle: SpotList[6]
  track: SpotTrack
}

/** Everyone else in the room. The 3D game reads this every frame, so it is plain data without React. */
export class Roster {
  readonly players = new Map<string, Other>()
  /** By player id. 'me' is the bubble over your own head. */
  readonly bubbles = new Map<string, Bubble>()
  /** Our own id, or null outside a room. */
  me: string | null = null
  /** Vehicles that someone has taken since the room opened: who drives them, or where they stand now. */
  readonly vehicles = new Map<string, SharedVehicle>()
  /** Vehicles the server has forgotten. The game takes them away and empties this list. */
  readonly goneVehicles: string[] = []

  reset(cards: PlayerCard[], me: string | null = null, vehicles: SharedVehicle[] = []) {
    this.me = me
    this.vehicles.clear()
    for (const vehicle of vehicles) this.vehicles.set(vehicle.id, vehicle)
    this.players.clear()
    for (const card of cards) this.put(card)
  }

  put(card: PlayerCard) {
    const { id, name, language, look, busy, away, spot } = card
    const old = this.players.get(id)
    const track = old?.track ?? new SpotTrack()
    if (!old) track.add(spot, performance.now())
    this.players.set(id, { id, name, language, look, busy, away, mode: spot[5], vehicle: spot[6], track })
  }

  /** What this player drives, with its paint. */
  vehicleOf(id: string) {
    for (const vehicle of this.vehicles.values()) if (vehicle.driver === id) return vehicle
    return null
  }

  remove(id: string) {
    this.players.delete(id)
    this.bubbles.delete(id)
  }

  move(spots: SpotList[]) {
    const now = performance.now()
    for (const spot of spots) {
      const player = this.players.get(spot[0])
      if (!player) continue // Our own position comes back too.
      player.track.add(spot, now)
      player.mode = spot[5]
      player.vehicle = spot[6]
    }
  }

  say(id: string, big: string, small = '') {
    // Longer sentences stay longer. The clock starts again when the translation arrives.
    const until = performance.now() + Math.max(6000, 2500 + (big.length + small.length) * 90)
    this.bubbles.set(id, { big, small, until, waiting: false })
  }

  wait(id: string) {
    this.bubbles.set(id, { big: 'translating...', small: '', until: performance.now() + 30_000, waiting: true })
  }

  /** Takes away "translating...", but leaves real words alone. */
  stopWaiting(id: string) {
    if (this.bubbles.get(id)?.waiting) this.bubbles.delete(id)
  }
}
