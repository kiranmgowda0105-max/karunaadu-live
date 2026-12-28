const CARD = 'karunaadu-rewards'

/** Our stamps and Guru points, signed by the server. A changed card is not accepted, so keep it as it is. */
export function rewardCard() {
  try {
    return localStorage.getItem(CARD)
  } catch {
    return null
  }
}

export function keepRewards(card: string) {
  try {
    localStorage.setItem(CARD, card)
  } catch {
    // They will be forgotten when the page closes.
  }
}
