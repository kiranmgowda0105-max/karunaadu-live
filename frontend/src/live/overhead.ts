import * as THREE from 'three'
import { text } from '../text/text.ts'
import { languageName } from '../text/languages.ts'
import type { Phrase } from '../game/fun/aiTalk.ts'
import type { Bubble, Roster } from './roster.ts'

export const TALK_DISTANCE = 8
const NAME_DISTANCE = 70

export type Place = { x: number; y: number; z: number; top: number }
type Tag = { root: HTMLDivElement; bubble: HTMLDivElement; name: HTMLElement; ask: HTMLButtonElement | null; shown: string; phrase: Phrase | null }

/** An AI person with a name tag, and perhaps a button. */
export type Guest = { id: string; name: string; state: string; place: Place; button: string | null; big: string; small: string; /** Tapping the bubble opens this. */ phrase?: Phrase | null; /** Not held at the edge of the screen when out of sight. */ loose?: boolean }

const point = new THREE.Vector3()
/** On phones the lower part of the screen belongs to the driving buttons. */
const BUTTONS = matchMedia('(pointer: coarse)').matches ? 200 : 0

/** Name tags, mic buttons and speech bubbles. They are normal page elements that follow a 3D point. */
export class Overhead {
  readonly root = document.createElement('div')
  /** The closest person you could ask to talk, or null. */
  nearest: string | null = null
  private readonly tags = new Map<string, Tag>()
  private readonly roster: Roster
  readonly ask: (id: string) => void
  private readonly open: (phrase: Phrase) => void

  constructor(roster: Roster, ask: (id: string) => void, open: (phrase: Phrase) => void) {
    this.open = open
    this.roster = roster
    this.ask = ask
    this.root.className = 'overhead'
  }

  update(places: Map<string, Place>, guests: Guest[], me: Place, camera: THREE.Camera, width: number, height: number) {
    const now = performance.now()
    let nearest = TALK_DISTANCE
    this.nearest = null
    for (const [id, tag] of this.tags) {
      if (id === 'me' || places.has(id) || guests.some((guest) => guest.id === id)) continue
      tag.root.remove()
      this.tags.delete(id)
    }
    for (const guest of guests) {
      const tag = this.tag(guest.id)
      tag.phrase = guest.phrase ?? null
      tag.bubble.classList.toggle('tag-tap', tag.phrase !== null)
      const bubble = guest.big ? { big: guest.big, small: guest.small, until: Infinity, waiting: false } : null
      this.write(tag, guest.name, guest.state, bubble, guest.button !== null, false, guest.button ?? '')
      this.place(tag, guest.place, camera, width, height, true, !guest.loose && (bubble !== null || guest.button !== null))
    }
    for (const [id, place] of places) {
      const other = this.roster.players.get(id)
      if (!other) continue
      const distance = Math.hypot(place.x - me.x, place.z - me.z)
      const tag = this.tag(id)
      const bubble = this.bubble(id, now)
      const free = !other.busy && !other.away
      if (free && distance < nearest) {
        nearest = distance
        this.nearest = id
      }
      const state = other.away ? text('reconnecting') : languageName(other.language)
      this.write(tag, other.name, state, bubble, free && distance < TALK_DISTANCE, other.language === 'kn-IN')
      this.place(tag, place, camera, width, height, distance < NAME_DISTANCE || bubble !== null, bubble !== null || (free && distance < TALK_DISTANCE))
    }
    const mine = this.bubble('me', now)
    const tag = this.tag('me')
    this.write(tag, '', '', mine, false, false)
    this.place(tag, me, camera, width, height, mine !== null, true)
  }

  private bubble(id: string, now: number) {
    const bubble = this.roster.bubbles.get(id)
    if (!bubble) return null
    if (bubble.until > now) return bubble
    this.roster.bubbles.delete(id)
    return null
  }

  private tag(id: string): Tag {
    const old = this.tags.get(id)
    if (old) return old
    const root = document.createElement('div')
    const bubble = document.createElement('div')
    const name = document.createElement('p')
    root.className = 'tag'
    bubble.className = 'tag-bubble'
    name.className = 'tag-name'
    root.append(bubble, name)
    const ask = id === 'me' ? null : document.createElement('button')
    if (ask) {
      ask.type = 'button'
      ask.className = 'tag-ask'
      ask.addEventListener('click', () => {
        this.ask(id)
        ask.blur()
      })
      root.append(ask)
    }
    this.root.append(root)
    const tag: Tag = { root, bubble, name, ask, shown: '', phrase: null }
    // Pressing is enough, because the bubble moves while its person walks.
    bubble.addEventListener('pointerdown', () => tag.phrase && this.open(tag.phrase))
    this.tags.set(id, tag)
    return tag
  }

  /** Touches the page only when something changed. textContent also keeps typed code from running. */
  private write(tag: Tag, name: string, state: string, bubble: Bubble | null, canAsk: boolean, local: boolean, button = `🎤 ${text('talkTo', { name })}`) {
    const shown = [name, state, bubble?.big, bubble?.small, canAsk, button].join('|')
    if (shown === tag.shown) return
    tag.shown = shown
    tag.name.textContent = name && `${name} · ${state}`
    tag.name.hidden = !name
    tag.name.classList.toggle('tag-local', local)
    tag.bubble.hidden = !bubble
    tag.bubble.classList.toggle('tag-waiting', bubble?.waiting ?? false)
    tag.bubble.replaceChildren()
    if (bubble) {
      const big = document.createElement('strong')
      big.textContent = bubble.big
      tag.bubble.append(big)
      if (bubble.small) {
        const small = document.createElement('span')
        small.textContent = bubble.small
        tag.bubble.append(small)
      }
    }
    if (tag.ask) {
      tag.ask.hidden = !canAsk
      tag.ask.textContent = button
    }
  }

  private place(tag: Tag, place: Place, camera: THREE.Camera, width: number, height: number, wanted: boolean, pinned = false) {
    point.set(place.x, place.y + place.top, place.z).applyMatrix4(camera.matrixWorldInverse)
    const behind = point.z > -0.1
    const side = Math.sign(point.x) || 1
    point.applyMatrix4(camera.projectionMatrix)
    // Words from someone out of sight wait at the edge of the screen, on the side where they are.
    if (pinned && (behind || Math.abs(point.x) > 1)) point.set(side, 0.35, 0)
    const visible = wanted && (pinned || !behind) && Math.abs(point.x) < 1.2 && Math.abs(point.y) < 1.3
    tag.root.hidden = !visible
    if (!visible) return
    // Keep bubbles on the screen, even close to an edge.
    const half = pinned ? tag.root.offsetWidth / 2 + 8 : 0
    const x = Math.max(half, Math.min(width - half, ((point.x + 1) / 2) * width))
    const y = Math.max(150, Math.min(height - BUTTONS, ((1 - point.y) / 2) * height))
    tag.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
  }
}
