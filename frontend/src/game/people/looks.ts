// Who lives in the city. "model" is a file in public/models.

export type Look = { model: string; female?: boolean; /** 1 is about 1.72 metres. */ height?: number }

/** The four looks a player can choose. The server only stores the number. */
export const PLAYER_LOOKS: { name: string; look: Look }[] = [
  { name: 'Red', look: { model: 'Male_Adult_06' } },
  { name: 'Purple', look: { model: 'Female_Adult_03', female: true } },
  { name: 'Blue', look: { model: 'Male_Adult_08' } },
  { name: 'Pink', look: { model: 'Female_Adult_05', female: true } },
]

type Role = 'boy' | 'girl' | 'uncle' | 'aunty' | 'student' | 'office' | 'elder' | 'shop'
export type Character = { role: Role; name: string; look: Look }

const man = (role: Role, name: string, model: string, height = 1): Character => ({ role, name, look: { model, height } })
const woman = (role: Role, name: string, model: string, height = 0.96): Character => ({ role, name, look: { model, height, female: true } })

/** People of the street. Names are common first names. */
export const PEOPLE: Character[] = [
  woman('aunty', 'Lakshmi', 'Saree_1'),
  man('uncle', 'Manjunath', 'Male_Adult_11'),
  woman('student', 'Kavya', 'Female_Adult_14'),
  man('student', 'Arjun', 'Male_Adult_09'),
  woman('office', 'Priya', 'Business_Female_04'),
  man('elder', 'Ramaiah', 'Veshti_2'),
  man('office', 'Suresh', 'Business_Male_07'),
  woman('aunty', 'Savitri', 'Saree_2'),
  man('boy', 'Chetan', 'Male_Child_01', 0.86),
  woman('girl', 'Ayesha', 'Female_Child_02', 0.84),
  man('uncle', 'Basavaraj', 'Veshti_1'),
  man('student', 'Nikhil', 'Male_Adult_20'),
  woman('office', 'Deepa', 'Female_Adult_15'),
  man('uncle', 'Santhosh', 'Delivery_Male_01'),
  woman('elder', 'Kamalamma', 'Saree_3'),
  man('uncle', 'Joseph', 'Male_Adult_03'),
  woman('student', 'Meghana', 'Female_Adult_07'),
  man('student', 'Rahul', 'Male_Adult_06'),
]

export const SHOPKEEPERS: Character[] = [
  man('shop', 'Ramesh', 'Business_Male_06'),
  woman('shop', 'Geetha', 'Saree_4'),
  man('shop', 'Shivu', 'Wood_Male_01'),
  man('shop', 'Iqbal', 'Male_Adult_15'),
  woman('shop', 'Mangala', 'Saree_2'),
  man('shop', 'Venkatesh', 'Veshti_2'),
]
