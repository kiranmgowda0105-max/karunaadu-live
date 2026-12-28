import { CAFE_SIGNS, APARTMENT_SIGNS, BUS_SIGN, CHURCH_SIGN, CLINIC_SIGNS, HOTEL_SIGNS, LAKE_SIGN, MARKET_SIGN, METRO_SIGN, OFFICE_SIGNS, RAIL_SIGN, SCHOOL_SIGN, PG_NOTICES, PG_SIGNS, SHOPS, STADIUM_SIGN, TEMPLE_SIGN, VIDHANA_SIGN, type Trade } from '../buildings/names.ts'
import type { Counter } from '../buildings/shopFront.ts'
import type { SignText } from '../signs.ts'
import type { CityKit } from '../world/kit.ts'
import { KERB } from '../world/plan.ts'
import { CARDS, placeOn, type Unit } from './cards.ts'

const LEAVES: Record<string, number[]> = { green: [0x5f7c44, 0x6a8648, 0x567444], flower: [0xd9577a, 0xe2653a, 0xf08fb0, 0xf2c14e], yellow: [0xf2c14e, 0xe8a33d], palm: [0x7da653] }
const NAMES: Record<string, SignText[]> = {
  cafe: CAFE_SIGNS, flats: APARTMENT_SIGNS, hotel: HOTEL_SIGNS, lodge: HOTEL_SIGNS, office: OFFICE_SIGNS, school: [SCHOOL_SIGN], market: [MARKET_SIGN], clinic: CLINIC_SIGNS,
  metro: [METRO_SIGN], stadium: [STADIUM_SIGN], lake: [LAKE_SIGN], bus: [BUS_SIGN], temple: [TEMPLE_SIGN], church: [CHURCH_SIGN], vidhana: [VIDHANA_SIGN], pg: PG_SIGNS,
}
/** Boards come in a few shapes, so the same words can share one picture. */
const SHAPES = [2.2, 4.4]
const recent: Trade[] = []

/** The leaves in the beds and pots of a model. */
export function grow(kit: CityKit, unit: Unit) {
  const [, sy] = unit.scale
  for (const { x, y, z, w, h, color } of CARDS[unit.card].plants) {
    const [px, pz] = placeOn(unit, x, z)
    kit.add('leaves', 'ball', px, KERB + y * sy - h * 0.12, pz, w, h, w, kit.pick(LEAVES[color] ?? LEAVES.green), kit.random() * 6)
  }
}

/** Stations in Majestic: trains in the west, metro in the south, buses in the north. */
const stationName = ({ x, z }: Unit) => (x < -900 ? RAIL_SIGN : z > 0 ? METRO_SIGN : BUS_SIGN)

/** Everything around a model that the game adds: words on the boards, shopkeepers, plants and solid walls. */
export function stand(kit: CityKit, unit: Unit, counters: Counter[]) {
  const card = CARDS[unit.card]
  const [sx, sy, sz] = unit.scale
  const [c, s] = [Math.cos(unit.turn), Math.sin(unit.turn)]
  kit.solidUnit(unit)
  grow(kit, unit)
  const boards = card.signs.map((sign) => ({ ...sign, used: false }))
  const write = (sign: (typeof boards)[number], text: SignText) => {
    sign.used = true
    const [px, pz] = placeOn(unit, sign.x, sign.z)
    const along = Math.abs(Math.cos(sign.turn))
    const w = sign.w * (sx * along + sz * (1 - along))
    const h = sign.h * sy
    // The nearest shape that fits on the board. The rest of the board is its frame.
    const shape = SHAPES.reduce((best, each) => (Math.abs(Math.log(each / (w / h))) < Math.abs(Math.log(best / (w / h))) ? each : best))
    kit.sign(text, px, KERB - 0.02 + sign.y * sy, pz, Math.min(w, h * shape), Math.min(h, w / shape), unit.turn + sign.turn)
  }
  for (const shop of card.shops) {
    if (shop.trade === 'pg') {
      const [x, z] = placeOn(unit, shop.x, shop.z)
      counters.push({ x, z, turn: unit.turn + shop.turn, trade: 'pg' })
      continue
    }
    const board = boards.filter((sign) => sign.kind === 'shop' && !sign.used).sort((a, b) => Math.hypot(a.x - shop.x, a.z - shop.z) - Math.hypot(b.x - shop.x, b.z - shop.z))[0]
    let choice = SHOPS.find(({ trade }) => trade === shop.trade)
    if (!choice) {
      do choice = kit.pick(SHOPS)
      while (recent.includes(choice.trade))
      recent.push(choice.trade)
      if (recent.length > 4) recent.shift()
    }
    if (board) write(board, kit.pick(choice.signs))
    if (shop.trade === 'closed') continue
    const [x, z] = placeOn(unit, shop.x, shop.z)
    counters.push({ x, z, turn: Math.atan2(Math.sin(shop.turn) * c + Math.cos(shop.turn) * s, Math.cos(shop.turn) * c - Math.sin(shop.turn) * s), trade: choice.trade })
  }
  for (const board of boards) if (!board.used && board.kind === 'shop') write(board, kit.pick(kit.pick(SHOPS).signs))
  boards.filter((sign) => sign.kind === 'info').forEach((sign, i) => write(sign, PG_NOTICES[i % PG_NOTICES.length]))
  const first = unit.card.split('-')[0]
  const names = first === 'station' ? [stationName(unit)] : NAMES[first]
  if (names) {
    const text = kit.pick(names)
    for (const sign of boards) if (!sign.used && sign.kind === 'name') write(sign, text)
  }
}
