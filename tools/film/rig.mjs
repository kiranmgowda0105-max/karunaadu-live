// Opens the game in recording mode and steps its clock by hand, so a shot is the same every time.
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { FFMPEG, OUT } from './paths.mjs'

const GAME = process.env.GAME ?? 'http://localhost:5174/?film=1'
export const FLAGS = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']

export async function openStage(size) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: FLAGS })
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height } })
  page.setDefaultTimeout(60_000)
  page.on('pageerror', (problem) => console.log('PAGE ERROR', String(problem).slice(0, 300)))
  // Everything that is random in the game comes from here.
  await page.addInitScript(() => { let s = 7; window.reseed = (to) => (s = to); Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647 })
  await page.route('**/api/lines/*/voice', (route) => route.abort()) // Sound is added later.
  await page.goto(GAME)
  await page.waitForFunction(() => document.querySelector('.film-list ul'))
  await page.evaluate(readFileSync(new URL('./shots.js', import.meta.url), 'utf8'))
  await page.evaluate(readFileSync(new URL('./stage.js', import.meta.url), 'utf8'))
  await page.evaluate((sharp) => window.film.open(sharp), size.sharp)
  return { browser, page }
}

/** One picture at this second of the shot. */
export async function still(page, name, at, to) {
  await page.evaluate((n) => window.film.start(n), name)
  const data = await page.evaluate((t) => window.film.jumpTo(t), at)
  writeFileSync(to, Buffer.from(data, 'base64'))
}

export async function shoot(page, name, { rate, width, height, quality }) {
  const seconds = await page.evaluate((n) => window.film.start(n), name)
  const file = `${OUT}shots/${name}.mp4`
  const out = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', `${rate}`, '-i', '-', '-vf', `scale=${width}:${height}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'fast', '-crf', `${quality}`, '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  const frames = Math.round(seconds * rate)
  for (let i = 0; i < frames; i++) {
    const data = await page.evaluate(([steps, small]) => window.film.next(steps, small), [30 / rate])
    if (!out.stdin.write(Buffer.from(data, 'base64'))) await new Promise((done) => out.stdin.once('drain', done))
  }
  out.stdin.end()
  await new Promise((done) => out.on('close', done))
  return seconds
}
