// node stills.mjs shot:second shot:second ...   one picture each, joined into video/film/stills.jpg
import { ff, OUT } from './paths.mjs'
import { openStage, still } from './rig.mjs'
const wanted = process.argv.slice(2).map((each) => each.split(':'))
const { browser, page } = await openStage({ width: 960, height: 540, sharp: 1 })
const files = []
for (const [i, [name, second = '1']] of wanted.entries()) {
  const file = `${OUT}shots/still-${String(i).padStart(2, '0')}.jpg`
  try { await still(page, name, +second, file); files.push(file) } catch (problem) { console.log(name, String(problem).slice(0, 400)) }
}
await browser.close()
const across = files.length > 1 ? 2 : 1
if (files.length) ff([...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]scale=960:540[v${i}]`).join(';')};${files.map((_, i) => `[v${i}]`).join('')}${files.length > 1 ? `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % across) * 960}_${Math.floor(i / across) * 540}`).join('|')}:fill=black` : 'null'}`, '-frames:v', '1', '-q:v', '3', `${OUT}stills.jpg`])
