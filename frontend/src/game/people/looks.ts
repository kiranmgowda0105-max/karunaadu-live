// What people look like. Only data here: colours, clothes and hair.

export type Look = {
  skin: number
  hair: number
  hairStyle: 'short' | 'side' | 'curly' | 'long' | 'bun' | 'plait' | 'thin' | 'cap'
  top: 'shirt' | 'tee' | 'kurta' | 'blouse' | 'jacket'
  topColor: number
  /** The collar, the border of a saree, or the shirt under a jacket. */
  trim: number
  bottom: 'jeans' | 'trousers' | 'leggings' | 'saree' | 'veshti' | 'skirt'
  bottomColor: number
  shoes: number
  female?: boolean
  face?: 'moustache' | 'beard' | 'bindi'
  extras?: ('glasses' | 'backpack' | 'sling' | 'dupatta' | 'apron' | 'jasmine' | 'tie' | 'towel')[]
  /** 1 is about 1.72 metres. */
  height?: number
  wide?: number
}

const BLACK = 0x1d1718
const GREY = 0xa9a39d
const [FAIR, WHEAT, BROWN, DEEP] = [0xc58c62, 0xad744c, 0x8d5a3b, 0x6e4229]
const JEANS = 0x36476b

/** The four looks a player can choose. The server only stores the number. */
export const PLAYER_LOOKS: { name: string; look: Look }[] = [
  {
    name: 'Student',
    look: { skin: BROWN, hair: BLACK, hairStyle: 'side', top: 'tee', topColor: 0xe8a33d, trim: 0xfaf0df, bottom: 'jeans', bottomColor: JEANS, shoes: 0xf3efe6, extras: ['backpack'] },
  },
  {
    name: 'Kurta',
    look: { skin: WHEAT, hair: 0x2a1b17, hairStyle: 'plait', top: 'kurta', topColor: 0x1f8a80, trim: 0xf2c14e, bottom: 'leggings', bottomColor: 0xf3e6cd, shoes: 0xa8643c, female: true, face: 'bindi', extras: ['dupatta', 'jasmine'], height: 0.95 },
  },
  {
    name: 'Office',
    look: { skin: WHEAT, hair: BLACK, hairStyle: 'short', top: 'shirt', topColor: 0xdfe8f0, trim: 0xffffff, bottom: 'trousers', bottomColor: 0x2c3142, shoes: 0x3a241a, face: 'beard', extras: ['glasses', 'sling'], height: 1.03 },
  },
  {
    name: 'Rider',
    look: { skin: FAIR, hair: 0x33201a, hairStyle: 'bun', top: 'jacket', topColor: 0xb53f52, trim: 0xf6efe2, bottom: 'jeans', bottomColor: 0x222a3d, shoes: 0x4a2f22, female: true, height: 0.98 },
  },
]

type Role = 'boy' | 'girl' | 'uncle' | 'aunty' | 'student' | 'office' | 'elder' | 'shop'
export type Character = { role: Role; name: string; look: Look }

const man = (look: Partial<Look>): Look => ({ skin: BROWN, hair: BLACK, hairStyle: 'short', top: 'shirt', topColor: 0xe9dcc6, trim: 0xffffff, bottom: 'trousers', bottomColor: 0x4a4038, shoes: 0x3a2a22, ...look })
const woman = (look: Partial<Look>): Look => ({ skin: WHEAT, hair: BLACK, hairStyle: 'plait', top: 'blouse', topColor: 0xb0305a, trim: 0xf2c14e, bottom: 'saree', bottomColor: 0x1f6f7a, shoes: 0x8a5a3c, female: true, face: 'bindi', height: 0.94, ...look })

/** People of the street. Names are common first names. */
export const PEOPLE: Character[] = [
  { role: 'aunty', name: 'Lakshmi', look: woman({ bottomColor: 0x8c1f4a, topColor: 0x2f6b45, extras: ['jasmine'], hairStyle: 'bun', wide: 1.12 }) },
  { role: 'uncle', name: 'Manjunath', look: man({ topColor: 0xa9c4d6, face: 'moustache', wide: 1.14 }) },
  { role: 'student', name: 'Kavya', look: woman({ top: 'kurta', topColor: 0xd98a3d, bottom: 'leggings', bottomColor: 0x3a2f5a, extras: ['backpack', 'dupatta'], trim: 0xf6ead2 }) },
  { role: 'student', name: 'Arjun', look: man({ top: 'tee', topColor: 0x3f8f8a, bottom: 'jeans', bottomColor: JEANS, shoes: 0xf0ece2, hairStyle: 'curly', extras: ['backpack'] }) },
  { role: 'office', name: 'Priya', look: woman({ skin: FAIR, top: 'shirt', topColor: 0xf3efe6, bottom: 'trousers', bottomColor: 0x3b3f52, hairStyle: 'long', extras: ['sling', 'glasses'], trim: 0xffffff }) },
  { role: 'elder', name: 'Ramaiah', look: man({ skin: DEEP, hair: GREY, hairStyle: 'thin', topColor: 0xf6f1e4, bottom: 'veshti', bottomColor: 0xfaf5e8, trim: 0xc8402f, face: 'moustache', extras: ['towel'], height: 0.95, shoes: 0x7a4a2c }) },
  { role: 'office', name: 'Suresh', look: man({ topColor: 0xb7cfe6, bottomColor: 0x23283a, extras: ['tie', 'sling'], trim: 0x8c2f3c }) },
  { role: 'aunty', name: 'Savitri', look: woman({ skin: BROWN, bottomColor: 0x4a7a3a, topColor: 0xc8402f, trim: 0xf6d77a, extras: ['jasmine'], wide: 1.06 }) },
  { role: 'boy', name: 'Chetan', look: man({ top: 'tee', topColor: 0xc8402f, bottom: 'jeans', bottomColor: 0x5a7196, hairStyle: 'side', shoes: 0xf0ece2, height: 0.8 }) },
  { role: 'girl', name: 'Anu', look: woman({ top: 'shirt', topColor: 0xf6f1e4, bottom: 'skirt', bottomColor: 0x27466b, trim: 0x27466b, shoes: 0x20242c, extras: ['backpack'], height: 0.76 }) },
  { role: 'uncle', name: 'Basavaraj', look: man({ skin: DEEP, topColor: 0xf3e3b8, bottom: 'veshti', bottomColor: 0xf6f1e4, trim: 0x2f6b45, face: 'moustache', wide: 1.08 }) },
  { role: 'student', name: 'Nikhil', look: man({ skin: FAIR, top: 'jacket', topColor: 0x4d5a7a, trim: 0xe9dcc6, bottom: 'jeans', bottomColor: 0x2a3550, shoes: 0xd9d2c6, hairStyle: 'side' }) },
  { role: 'aunty', name: 'Fathima', look: woman({ top: 'kurta', topColor: 0x5a4a8a, bottom: 'leggings', bottomColor: 0xe9dcc6, trim: 0xd9c4e6, face: undefined, extras: ['dupatta'], hairStyle: 'long', wide: 1.05 }) },
  { role: 'office', name: 'Deepa', look: woman({ skin: BROWN, bottomColor: 0xd9777a, topColor: 0x5a2f4a, trim: 0xfaf0df, hairStyle: 'long', extras: ['sling'] }) },
  { role: 'elder', name: 'Kamalamma', look: woman({ hair: GREY, hairStyle: 'bun', bottomColor: 0x7a5a8a, topColor: 0x3b3040, trim: 0xe9dcc6, height: 0.88 }) },
  { role: 'uncle', name: 'Joseph', look: man({ skin: WHEAT, top: 'shirt', topColor: 0x8fb09a, bottomColor: 0x5a4a3a, hair: 0x4a4444, extras: ['glasses'] }) },
  { role: 'girl', name: 'Meghana', look: woman({ skin: FAIR, top: 'tee', topColor: 0xf08fb0, bottom: 'jeans', bottomColor: JEANS, shoes: 0xf3efe6, hairStyle: 'long', face: undefined }) },
  { role: 'boy', name: 'Rahul', look: man({ top: 'kurta', topColor: 0xf2c14e, trim: 0x8c2f3c, bottom: 'leggings', bottomColor: 0xf6f1e4, hairStyle: 'curly', shoes: 0x8a5a3c }) },
]

export const SHOPKEEPERS: Character[] = [
  { role: 'shop', name: 'Ramesh', look: man({ topColor: 0xe2a05a, face: 'moustache', extras: ['apron'], trim: 0xf6f1e4, wide: 1.1 }) },
  { role: 'shop', name: 'Geetha', look: woman({ bottomColor: 0xe07a3d, topColor: 0x2f5f5a, extras: ['jasmine'] }) },
  { role: 'shop', name: 'Shivu', look: man({ skin: DEEP, top: 'tee', topColor: 0x4f7f9a, bottom: 'veshti', bottomColor: 0x6a7aa0, trim: 0xe9dcc6, extras: ['towel'] }) },
  { role: 'shop', name: 'Iqbal', look: man({ skin: WHEAT, top: 'kurta', topColor: 0xf3efe4, bottom: 'leggings', bottomColor: 0xe9e2d2, face: 'beard', hairStyle: 'short' }) },
  { role: 'shop', name: 'Mangala', look: woman({ skin: BROWN, bottomColor: 0x7a2f8a, topColor: 0xf2a03c, extras: ['jasmine'], hairStyle: 'bun', wide: 1.1 }) },
  { role: 'shop', name: 'Venkatesh', look: man({ topColor: 0xf6f1e4, hair: GREY, hairStyle: 'thin', extras: ['glasses', 'apron'], trim: 0x5f8f6a }) },
]
