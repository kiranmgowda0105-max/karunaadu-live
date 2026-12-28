import type { CityGame, Saved } from './cityGame.ts'
import type { MissionStage } from './fun/mission.ts'
import type { Ride } from './fun/ride.ts'
import type { Sound } from './sound.ts'

/**
 * What the page needs from a game. There are two: CityGame draws the 3D city, and SimpleGame draws nothing.
 * Only types are imported here, so the large 3D code is not downloaded with the page.
 */
export type Game = Pick<CityGame,
  'player' | 'place' | 'press' | 'look' | 'setWalk' | 'toggleFast' | 'horn' | 'askNearest' | 'switchMode' | 'backToStart' | 'driving' | 'getOut' | 'setLook' | 'setTalk' |
  'lineUp' | 'jumpTo' | 'dispose' | 'sayAbove' | 'endLesson' | 'openMission' | 'closeMission' | 'faceMission' | 'followMission' | 'openLastLine' | 'toggleBat' | 'swing' | 'sayInMission' | 'showShapes'
> & {
  save: () => Saved | null
  sound: Pick<Sound, 'wake' | 'setMuted' | 'bell'>
  ride: Pick<Ride, 'route' | 'choose' | 'cancel'>
  mission: Pick<MissionStage, 'route' | 'onWay' | 'forget' | 'finish'> & { actor: unknown }
}
