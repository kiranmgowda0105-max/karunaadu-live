// Records the real app in two separate browsers, in real time. Nothing on the screen is drawn or changed by us,
// except a ring that shows where the mouse is. The microphones play our test voices.
// node demo.mjs talk http://localhost:8091/      node demo.mjs lesson http://localhost:8091/
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { OUT } from './paths.mjs'
import { FLAGS } from './rig.mjs'

const [part, address] = process.argv.slice(2)
const folder = `${OUT}demo/${part}${process.env.TRY ?? ''}/`
rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true })
const SIZE = { width: 912, height: 780 }
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const notes = []
const note = (what, more = {}) => { notes.push({ at: Date.now(), what, ...more }); console.log(((Date.now() - began) / 1000).toFixed(2), what, more.text ?? '') }
const began = Date.now()

async function open(who) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: FLAGS })
  const context = await browser.newContext({ viewport: SIZE, permissions: ['microphone'] })
  const page = await context.newPage()
  page.setDefaultTimeout(25_000)
  page.on('pageerror', (problem) => note('PAGE ERROR', { text: String(problem) }))
  await page.exposeFunction('filmHeard', (src, at) => { const file = `${who}-${notes.length}.bin`; writeFileSync(folder + file, Buffer.from(src, 'base64')); notes.push({ at, what: 'heard', who, file, size: src.length }); console.log(((at - began) / 1000).toFixed(2), who, 'hears a voice', src.length) })
  await page.exposeFunction('filmSaid', (at) => notes.push({ at, what: 'said', who }))
  await page.addInitScript(() => {
    // The microphone: a voice file that we start by hand.
    let audio, out
    const ready = () => { if (!audio) { audio = new AudioContext(); out = audio.createMediaStreamDestination(); const hum = audio.createConstantSource(); hum.offset.value = 0; hum.connect(out); hum.start() } return audio.resume() }
    navigator.mediaDevices.getUserMedia = async () => { await ready(); return out.stream.clone() }
    window.filmSay = async (data) => { await ready(); const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); const player = audio.createBufferSource(); player.buffer = await audio.decodeAudioData(bytes.buffer); player.connect(out); player.start(); window.filmSaid(Date.now()); return player.buffer.duration }
    // Every sound that the app plays for the player, at the moment when it starts.
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const { src } = this
      this.addEventListener('playing', async () => { const at = Date.now(); const bytes = new Uint8Array(await (await fetch(src)).arrayBuffer()); let text = ''; for (const b of bytes) text += String.fromCharCode(b); if (bytes.length > 3000) window.filmHeard(btoa(text), at) }, { once: true })
      return play.call(this)
    }
    addEventListener('DOMContentLoaded', () => {
      const ring = document.createElement('div')
      ring.style.cssText = 'position:fixed;z-index:99999;width:26px;height:26px;margin:-13px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 2px #0006;background:#ffffff40;pointer-events:none;left:-60px;top:0;transition:transform .12s'
      document.documentElement.append(ring)
      addEventListener('mousemove', (e) => { ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px' }, true)
      addEventListener('mousedown', () => { ring.style.transform = 'scale(.7)'; ring.style.background = '#f5c22ecc' }, true)
      addEventListener('mouseup', () => { ring.style.transform = ''; ring.style.background = '#ffffff40' }, true)
    })
  })
  // Prepared street voices are never asked for, because a missing one would cost a call.
  await page.route('**/api/lines/*/voice', (route) => route.abort())
  await page.goto(address)
  return { who, browser, page, frames: [], place: { x: 456, y: 420 } }
}

async function record(side) {
  const line = await side.page.context().newCDPSession(side.page)
  line.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const name = `${side.who}-${String(side.frames.length).padStart(5, '0')}.jpg`
    side.frames.push({ name, at: metadata.timestamp * 1000 }); writeFileSync(folder + name, Buffer.from(data, 'base64'))
    void line.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await line.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: SIZE.width, maxHeight: SIZE.height, everyNthFrame: 1 })
}

const middle = async (locator) => { await locator.waitFor(); const box = await locator.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 } }
/** Moves the mouse like a hand. */
async function moveTo(side, to, ms = 500) {
  const from = side.place, steps = Math.round(ms / 16)
  for (let i = 1; i <= steps; i++) { const v = i / steps, e = v * v * (3 - 2 * v); await side.page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e); await wait(9) }
  side.place = to
}
async function press(side, locator, what) { await moveTo(side, await middle(locator)); await wait(180); await side.page.mouse.down(); await wait(90); await side.page.mouse.up(); note(what) }
async function speak(side, line, text) {
  const button = side.page.locator('.talk-hold:not([disabled])')
  await moveTo(side, await middle(button), 350)
  await side.page.mouse.down(); await wait(260)
  const seconds = await side.page.evaluate((data) => window.filmSay(data), readFileSync(`${OUT}voices/${line}.wav`).toString('base64'))
  note('speaks', { who: side.who, line, text }); await wait(seconds * 1000 - 120)
  await side.page.mouse.up(); note('lets go', { who: side.who })
}
const heardBy = (who) => notes.filter((n) => n.what === 'heard' && n.who === who && n.size > 5000).length
const until = async (test, ms = 25_000) => { const end = Date.now() + ms; while (!test()) { if (Date.now() > end) throw new Error('waited too long'); await wait(30) } }
const enter = async ({ page }, name, language, look, room) => { await wait(3500); await page.locator('input[autocomplete=off]').first().fill(name); await page.locator('.join-card select').first().selectOption(language); await page.locator('.join-looks input').nth(look).check({ force: true }); await page.locator('input[pattern]').fill(room); await page.locator('.join-go').click(); await page.locator('.room-info').waitFor() }

const [a, k] = await Promise.all([open('aman'), open('kavya')])
let failed = false
try {
  const room = 'film-' + (Date.now() % 100000)
  await enter(k, 'Kavya', 'kn-IN', 3, room); await enter(a, 'Aman', 'hi-IN', 2, room)
  await wait(6000)
  await Promise.all([record(a), record(k)]); await wait(700); note('start')
  if (part === 'book') {
    // Aman puts the phrase into his own phrase book.
    await a.page.evaluate(() => { const bar = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('मेन्यू')); bar.click() }); await wait(300)
    await a.page.locator('button', { hasText: 'मेरी कन्नड़' }).or(a.page.locator('button.open-phrases')).first().click(); await wait(600)
    await a.page.locator('.phrase-book details').nth(5).locator('summary').click(); await wait(400)
    const row = a.page.locator('.phrase-book details').nth(5).locator('section').locator('xpath=.//*[contains(text(),"ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ")]/ancestor::*[.//button[@aria-pressed]][1]').first()
    await row.scrollIntoViewIfNeeded(); await wait(500); note('phrase book')
    await press(a, row.locator('button[aria-pressed]').first(), 'saves the phrase'); await wait(900)
    await a.page.locator('.phrase-book').evaluate((box) => box.scrollTo({ top: 0, behavior: 'smooth' })); await wait(2200)
    note('end')
    throw 'done'
  }
  await press(a, a.page.locator('.tag-ask:visible').first(), 'aman asks')
  await wait(500); await press(k, k.page.locator('.talk-request button').first(), 'kavya accepts')
  await Promise.all([a, k].map(({ page }) => page.locator('.talk-hold').waitFor())); await wait(700)
  if (part === 'talk') {
    await speak(a, 'aman-metro')
    await until(() => heardBy('kavya') >= 2); await wait(3300)
    await speak(k, 'kavya-straight'); await until(() => heardBy('aman') >= 2); await wait(3600)
  } else {
    await press(a, a.page.locator('.lesson-start'), 'lesson'); await k.page.locator('.lesson-phrase').waitFor(); await wait(400)
    for (const line of (process.env.LINES ?? 'much,less').split(',')) {
      note('phrase ' + line)
      const before = heardBy('aman')
      await speak(k, 'kavya-' + line); await until(() => heardBy('aman') > before)
      await a.page.locator('.talk-hold:not([disabled])').waitFor(); await wait(3600)
      await speak(a, line === 'much' ? 'aman-much-twice' : 'aman-' + line); await k.page.locator('.lesson .yes').waitFor(); if (await k.page.locator('.lesson .yes').isDisabled()) throw new Error('the words did not match'); note('server says right'); await wait(1300)
      await press(k, k.page.locator('.lesson .yes'), 'kavya says correct'); await wait(2600)
    }
  }
  note('end')
} catch (problem) { if (problem !== 'done') { failed = true; note('FAILED', { text: String(problem).slice(0, 300) }); await a.page.screenshot({ path: folder + 'fail-a.png' }); await k.page.screenshot({ path: folder + 'fail-k.png' }) } }
for (const side of [a, k]) console.log(side.who, side.frames.length, 'frames', (side.frames.length / ((side.frames.at(-1)?.at - side.frames[0]?.at) / 1000)).toFixed(1), 'a second')
writeFileSync(folder + 'notes.json', JSON.stringify({ notes, aman: a.frames, kavya: k.frames }))
await Promise.all([a, k].map(({ browser }) => browser.close()))
process.exit(failed ? 1 : 0)
