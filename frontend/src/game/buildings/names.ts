import type { SignText } from '../signs.ts'

// Invented, everyday names. No real brands. A Kannada speaker should check the spellings.
const sign = (kannada: string, english: string, paint: string, ink = '#fff3dc'): SignText => ({ kannada, english, paint, ink })

export const SHOP_SIGNS = [
  sign('ಚಹಾ ಅಂಗಡಿ', 'Tea Shop', '#2f6b45'),
  sign('ಪುಸ್ತಕ ಮಳಿಗೆ', 'Book Shop', '#23527a', '#ffe9b8'),
  sign('ಹೂವಿನ ಅಂಗಡಿ', 'Flower Shop', '#f4b63f', '#6b1f3a'),
  sign('ತಿಂಡಿ ಮನೆ', 'Tiffin House', '#c8402f'),
  sign('ತರಕಾರಿ ಅಂಗಡಿ', 'Vegetable Shop', '#4b8b3b'),
  sign('ಸಿಹಿ ತಿಂಡಿ', 'Sweets', '#d9577a'),
  sign('ಬಟ್ಟೆ ಅಂಗಡಿ', 'Clothes Shop', '#6a4a93', '#ffe9b8'),
  sign('ಸೈಕಲ್ ರಿಪೇರಿ', 'Cycle Repair', '#1f6f7a'),
  sign('ಔಷಧಿ ಅಂಗಡಿ', 'Medicines', '#f3efe4', '#1f7a46'),
  sign('ಮೊಬೈಲ್ ರಿಪೇರಿ', 'Mobile Repair', '#20242c', '#ffc24d'),
  sign('ಹಣ್ಣಿನ ಅಂಗಡಿ', 'Fruit Shop', '#e2762f'),
  sign('ಪಾತ್ರೆ ಅಂಗಡಿ', 'Vessels', '#8c3b2e', '#ffe9b8'),
  sign('ದಿನಸಿ ಅಂಗಡಿ', 'Provisions', '#f1d25c', '#5a2b17'),
]

export const CAFE_SIGNS = [
  sign('ಕಾಫಿ ಮನೆ', 'Coffee House', '#3b2a24', '#f6d9a8'),
  sign('ಮಳೆ ಕೆಫೆ', 'Rain Cafe', '#2f4f63', '#f3efe4'),
  sign('ಹಸಿರು ಕೆಫೆ', 'Green Cafe', '#33553c', '#f3e9c8'),
  sign('ನೀಲಿ ಹಕ್ಕಿ ಕೆಫೆ', 'Blue Bird Cafe', '#f3e9d8', '#28508a'),
]

export const HOTEL_SIGNS = [
  sign('ಹೋಟೆಲ್ ಸಂಜೆ', 'Hotel Sanje', '#8f2036', '#ffd98a'),
  sign('ಹೋಟೆಲ್ ಹೊಂಬಿಸಿಲು', 'Hotel Hombisilu', '#27315f', '#ffd98a'),
  sign('ವಸತಿ ಗೃಹ', 'Lodge', '#f1c23f', '#7a1f1f'),
]

export const OFFICE_SIGNS = [
  sign('ಕಲ್ಪನೆ ಲ್ಯಾಬ್ಸ್', 'Kalpane Labs', '#20242c', '#8fd0c8'),
  sign('ಬೆಳಕು ಸ್ಟುಡಿಯೋ', 'Belaku Studio', '#f3efe4', '#c8402f'),
]

export const APARTMENT_SIGNS = [
  sign('ಕೆರೆ ನೋಟ', 'Lake View Homes', '#2d5f73'),
  sign('ಹಸಿರು ನೆಲೆ', 'Green Homes', '#3f6b45'),
]
