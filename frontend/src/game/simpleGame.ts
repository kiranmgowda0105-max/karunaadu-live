import type { Roster } from '../live/roster.ts'
import type { Status } from './cityGame.ts'
import type { Local } from './fun/aiTalk.ts'
import type { Direction } from './fun/missionPlace.ts'
import type { Game } from './game.ts'
import type { PlayerState } from './playerState.ts'
import { Sound } from './sound.ts'
import { AREAS, areaAt, type AreaId, type Place } from './world/plan.ts'

const START: Place = AREAS[0].arrive

/**
 * The game without 3D. You still have a place in the city, so people who play in 3D see you standing there.
 * Everything that only moves or draws does nothing.
 */
export class SimpleGame implements Game {
  readonly sound = new Sound()
  readonly ride = { route: [], choose: () => false, cancel: () => {} }
  readonly mission: Game['mission'] = { actor: null, route: [], onWay: () => {}, forget: () => {}, finish: () => {} }
  place: Place = { ...START }
  private lesson: Local | null = null
  private readonly roster: Roster
  private readonly onStatus: (status: Status) => void

  constructor(roster: Roster, onStatus: (status: Status) => void) {
    this.roster = roster
    this.onStatus = onStatus
    this.tell()
  }

  get player(): PlayerState {
    const { x, z, heading } = this.place
    return { x, y: 0, z, heading, mode: 'walking', vehicle: null, speed: 0, area: areaAt(x, z).id }
  }

  private tell() {
    this.onStatus({
      mode: 'walking', vehicle: 'auto', canSwitch: false, area: areaAt(this.place.x, this.place.z).id, near: null, ride: null, event: null, scene: null,
      lesson: this.lesson,
      // Nobody has to walk here, so the person of a mission is always close enough to talk.
      mission: this.mission.actor ? { distance: 'here', metres: 0 } : null,
    })
  }

  /** The server only lets people talk who are close to each other, so stand next to them first. */
  standNear(id: string) {
    const other = this.roster.players.get(id)
    if (!other) return
    const { x, z, heading } = other.track.at(performance.now())
    this.place = { x: x - Math.sin(heading) * 2.4, z: z - Math.cos(heading) * 2.4, heading: heading + Math.PI }
    this.tell()
  }

  startLesson(local: Local) {
    this.lesson = local
    this.tell()
  }

  openLastLine() {}
  toggleBat() {}
  swing() {}

  endLesson() {
    this.lesson = null
    this.tell()
  }

  showShapes() {}

  openMission(): Direction[] {
    this.lesson = null
    this.mission.actor = true
    this.tell()
    return ['dir-left', 'dir-straight', 'dir-right']
  }

  closeMission() {
    this.mission.actor = null
    this.tell()
  }

  jumpTo(id: AreaId) {
    this.place = { ...AREAS.find((area) => area.id === id)!.arrive }
    this.tell()
  }

  backToStart() {
    this.place = { ...START }
    this.tell()
  }

  /** Not everyone on the same spot. */
  lineUp() {
    const angle = Math.random() * Math.PI * 2
    this.place = { ...START, x: START.x + Math.cos(angle) * 5, z: START.z + Math.sin(angle) * 5 }
  }

  save() {
    return null
  }

  dispose() {
    this.sound.close()
  }

  press() {}
  look() {}
  setWalk() {}
  toggleFast() {}
  horn() {}
  askNearest() {}
  switchMode() {}
  readonly driving = null
  getOut() {}
  setLook() {}
  setTalk() {}
  sayAbove() {}
  faceMission() {}
  followMission() {}
  sayInMission() {}
}
