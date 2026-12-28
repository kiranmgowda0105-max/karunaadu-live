// node record.mjs lost oota title ...   records these shots at full quality into video/film/shots
import { openStage, shoot } from './rig.mjs'
const { browser, page } = await openStage({ width: 1920, height: 1080, sharp: 1 })
for (const name of process.argv.slice(2)) { const from = Date.now(); const seconds = await shoot(page, name, { rate: 30, width: 1920, height: 1080, quality: 15 }); console.log(name, seconds, 's of film took', Math.round((Date.now() - from) / 1000), 's') }
await browser.close()
