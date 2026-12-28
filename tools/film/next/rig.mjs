// node next/rig.mjs still go:1 mysuru:4 ...     node next/rig.mjs film go fly mysuru ...
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { ff, FFMPEG, OUT } from '../paths.mjs'
import { FLAGS } from '../rig.mjs'
import { START } from './plan.mjs'
const [job, ...names] = process.argv.slice(2), film = job === 'film', dir = `${OUT}next/`; mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: FLAGS }), page = await browser.newPage({ viewport: film ? { width: 1920, height: 1080 } : { width: 960, height: 540 } })
page.setDefaultTimeout(80_000); page.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 400))); page.on('console', (m) => /error/i.test(m.type()) && !/WebSocket|Failed to load/.test(m.text()) && console.log(m.text().slice(0, 600)))
await page.addInitScript(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647 })
await page.route('**/next.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf8><body></body>' }))
await page.goto('http://localhost:5174/next.html'); await page.evaluate(readFileSync(new URL('./world.js', import.meta.url), 'utf8')); await page.evaluate(async () => { window.next = await window.makeNext(1) })
const get = (n, s) => page.evaluate(([n, s, c]) => window.next.draw(n, s, c), [n, s, (START[n] ?? 0) + s])
if (!film) { const files = []; for (const [i, w] of names.entries()) { const [n, s] = w.split(':'); for (let k = 5; k > 0; k--) await get(n, Math.max(0, +s - k / 30)); files.push(`${dir}still-${process.env.NAME ?? ''}${i}.jpg`); writeFileSync(files[i], Buffer.from(await get(n, +s), 'base64')) }
  ff([...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % 2) * 960}_${Math.floor(i / 2) * 540}`).join('|')}:fill=black`, '-frames:v', '1', '-q:v', '3', `${dir}${process.env.NAME ?? 'stills'}.jpg`]) }
else for (const w of names) { const [n, seconds] = w.split(':'), out = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', `${dir}${n}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), from = Date.now()
  for (let i = 0; i < Math.round(+seconds * 30); i++) if (!out.stdin.write(Buffer.from(await get(n, i / 30), 'base64'))) await new Promise((d) => out.stdin.once('drain', d)); out.stdin.end(); await new Promise((d) => out.on('close', d)); console.log(n, Math.round((Date.now() - from) / 1000), 's') }
await browser.close()
