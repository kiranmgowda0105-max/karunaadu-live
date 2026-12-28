import type { SignText } from '../signs.ts'

// Invented, everyday names. No real brands. A Kannada speaker should check the spellings.
const sign = (kannada: string, english: string, paint: string, ink = '#fff3dc'): SignText => ({ kannada, english, paint, ink })

/** What a shop sells decides what stands in front of it. */
export type Shop = 'bakery' | 'tea' | 'darshini' | 'medical' | 'mobile' | 'flowers' | 'tailor' | 'books' | 'salon' | 'fruit' | 'provisions'

/** What someone at a counter does. The owner of a PG has no shop, but a desk. */
export type Trade = Shop | 'pg'

export const SHOPS: { trade: Shop; signs: SignText[] }[] = [
  { trade: 'bakery', signs: [sign('ಅಮ್ಮ ಬೇಕರಿ', 'Amma Bakery', '#d9577a'), sign('ಬೆಣ್ಣೆ ಬಿಸ್ಕತ್ ಬೇಕರಿ', 'Benne Biscuit Bakery', '#f1d25c', '#5a2b17')] },
  { trade: 'tea', signs: [sign('ಚಹಾ ಅಂಗಡಿ', 'Tea Shop', '#2f6b45'), sign('ಸಂಜೆ ಚಹಾ', 'Sanje Tea', '#8c3b2e', '#ffe9b8')] },
  { trade: 'darshini', signs: [sign('ಮಲ್ಲಿಗೆ ದರ್ಶಿನಿ', 'Mallige Darshini', '#c8402f'), sign('ತಿಂಡಿ ಮನೆ', 'Tiffin House', '#1f5a43', '#ffd98a')] },
  { trade: 'medical', signs: [sign('ಔಷಧಿ ಅಂಗಡಿ', 'Medicines', '#f3efe4', '#1f7a46'), sign('ಆರೋಗ್ಯ ಮೆಡಿಕಲ್ಸ್', 'Arogya Medicals', '#1f7a46')] },
  { trade: 'mobile', signs: [sign('ಮೊಬೈಲ್ ರಿಪೇರಿ', 'Mobile Repair', '#20242c', '#ffc24d'), sign('ಮಿಂಚು ಮೊಬೈಲ್ಸ್', 'Minchu Mobiles', '#23527a', '#ffe9b8')] },
  { trade: 'flowers', signs: [sign('ಹೂವಿನ ಅಂಗಡಿ', 'Flower Shop', '#f4b63f', '#6b1f3a'), sign('ಸಂಪಿಗೆ ಹೂವು', 'Sampige Flowers', '#7a2f5b', '#ffd9e6')] },
  { trade: 'tailor', signs: [sign('ಸೂಜಿ ದಾರ ಟೈಲರ್ಸ್', 'Sooji Daara Tailors', '#6a4a93', '#ffe9b8'), sign('ಬಟ್ಟೆ ಅಂಗಡಿ', 'Clothes Shop', '#1f6f7a')] },
  { trade: 'books', signs: [sign('ಪುಸ್ತಕ ಮಳಿಗೆ', 'Book Shop', '#23527a', '#ffe9b8'), sign('ಅಕ್ಷರ ಪುಸ್ತಕಗಳು', 'Akshara Books', '#5a3420', '#ffe9b8')] },
  { trade: 'salon', signs: [sign('ಕನ್ನಡಿ ಸಲೂನ್', 'Kannadi Salon', '#1d3b52', '#f7a8c0'), sign('ಹೊಸ ನೋಟ ಸಲೂನ್', 'Hosa Nota Salon', '#b23a5c')] },
  { trade: 'fruit', signs: [sign('ಹಣ್ಣಿನ ಅಂಗಡಿ', 'Fruit Shop', '#e2762f'), sign('ತರಕಾರಿ ಅಂಗಡಿ', 'Vegetable Shop', '#4b8b3b')] },
  { trade: 'provisions', signs: [sign('ದಿನಸಿ ಅಂಗಡಿ', 'Provisions', '#f1d25c', '#5a2b17'), sign('ಪಾತ್ರೆ ಅಂಗಡಿ', 'Vessels', '#8c3b2e', '#ffe9b8')] },
]

export const CAFE_SIGNS = [
  sign('ಕಾಫಿ ಮನೆ', 'Coffee House', '#3b2a24', '#f6d9a8'), sign('ಮಳೆ ಕೆಫೆ', 'Rain Cafe', '#2f4f63', '#f3efe4'),
  sign('ಹಸಿರು ಕೆಫೆ', 'Green Cafe', '#33553c', '#f3e9c8'), sign('ನೀಲಿ ಹಕ್ಕಿ ಕೆಫೆ', 'Blue Bird Cafe', '#f3e9d8', '#28508a'),
]
export const HOTEL_SIGNS = [
  sign('ಹೋಟೆಲ್ ಸಂಜೆ', 'Hotel Sanje', '#8f2036', '#ffd98a'), sign('ಹೋಟೆಲ್ ಹೊಂಬಿಸಿಲು', 'Hotel Hombisilu', '#27315f', '#ffd98a'),
  sign('ವಸತಿ ಗೃಹ', 'Lodge', '#f1c23f', '#7a1f1f'),
]
export const OFFICE_SIGNS = [
  sign('ಕಲ್ಪನೆ ಲ್ಯಾಬ್ಸ್', 'Kalpane Labs', '#20242c', '#8fd0c8'), sign('ಬೆಳಕು ಸ್ಟುಡಿಯೋ', 'Belaku Studio', '#f3efe4', '#c8402f'),
  sign('ಮುಗಿಲು ಟೆಕ್', 'Mugilu Tech', '#27466b', '#e8f1f5'),
]
export const APARTMENT_SIGNS = [sign('ಕೆರೆ ನೋಟ', 'Lake View Homes', '#2d5f73'), sign('ಹಸಿರು ನೆಲೆ', 'Green Homes', '#3f6b45'), sign('ಹೊಂಗೆ ನೆರಳು', 'Honge Shade', '#7a4a2c')]
/** PG: a house where students and office workers rent a bed. */
export const PG_SIGNS = [
  sign('ಅಮ್ಮನ ಮನೆ ಪಿಜಿ', 'Ammana Mane PG', '#8f2036', '#ffd98a'), sign('ಹೊಂಗಿರಣ ಪಿಜಿ', 'Hongirana PG', '#f4b63f', '#6b1f3a'),
  sign('ನೆಮ್ಮದಿ ಪಿಜಿ', 'Nemmadi PG', '#1f6f7a'), sign('ಸಂಪಿಗೆ ಪಿಜಿ', 'Sampige PG', '#7a2f5b', '#ffd9e6'), sign('ಗೆಳೆಯರ ಪಿಜಿ', 'Geleyara PG', '#27315f', '#ffd98a'),
]
export const PG_NOTICES = [
  sign('ರೂಮ್ ಖಾಲಿ ಇದೆ', 'Rooms available', '#c8402f', '#fff3dc'), sign('ಊಟ · ವೈಫೈ · ಬಿಸಿನೀರು', 'Food · WiFi · Hot water', '#f3efe4', '#1f5a43'),
]
export const MARKET_SIGN = sign('ಮಾರುಕಟ್ಟೆ', 'Market', '#8c1f1f', '#f4c23f')
export const CLINIC_SIGNS = [sign('ಆರೋಗ್ಯ ಕ್ಲಿನಿಕ್', 'Arogya Clinic', '#f3efe4', '#1f7a46'), sign('ನೆಮ್ಮದಿ ಕ್ಲಿನಿಕ್', 'Nemmadi Clinic', '#1f6f7a')]
export const SCHOOL_SIGN = sign('ಶಾಲೆ', 'School', '#27466b', '#fff3dc')
export const TEMPLE_SIGN = sign('ದೇವಸ್ಥಾನ', 'Temple', '#8c1f1f', '#f4c23f')
export const VIDHANA_SIGN = sign('ವಿಧಾನ ಸೌಧ', 'Vidhana Soudha', '#d8cab0', '#5a3420')
export const CHURCH_SIGN = sign('ಚರ್ಚ್', 'Church', '#3b4a63', '#fff3dc')
export const METRO_SIGN = sign('ಮೆಟ್ರೋ ನಿಲ್ದಾಣ', 'Metro Station', '#5a2f72')
export const RAIL_SIGN = sign('ಬೆಂಗಳೂರು ರೈಲು ನಿಲ್ದಾಣ', 'Bengaluru Railway Station', '#f1c23f', '#20242c')
export const BUS_SIGN = sign('ಬಸ್ ನಿಲ್ದಾಣ', 'Bus Station', '#c8402f', '#fff3dc')
export const STADIUM_SIGN = sign('ಒಳಾಂಗಣ ಕ್ರೀಡಾಂಗಣ', 'Indoor Stadium', '#23527a', '#fff3dc')
export const LAKE_SIGN = sign('ಅಗರ ಕೆರೆ', 'Agara Lake', '#1f5a63', '#fff3dc')
export const POSTERS = [
  sign('ಸಂಗೀತ ಸಂಜೆ', 'Music Evening', '#3a2f66', '#ffd98a'), sign('ಯಕ್ಷಗಾನ', 'Yakshagana', '#b5302a', '#ffe9b8'), sign('ಕ್ರಿಕೆಟ್ ಪಂದ್ಯ', 'Cricket Match', '#2f6b45'),
]
