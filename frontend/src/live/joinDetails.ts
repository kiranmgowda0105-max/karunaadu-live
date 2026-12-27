import type { JoinDetails } from './messages.ts'

const STORED = 'karunaadu-join'

export function lastDetails(): JoinDetails {
  const start: JoinDetails = { name: '', language: 'kn-IN', room: 'bengaluru', look: 0 }
  try {
    Object.assign(start, JSON.parse(localStorage.getItem(STORED) ?? '{}'))
  } catch {
    // Nothing saved yet, or storage is turned off.
  }
  // A link like ?room=team7 fills in the room for a friend.
  const room = new URLSearchParams(location.search).get('room')
  return room ? { ...start, room } : start
}

export function remember(details: JoinDetails) {
  try {
    localStorage.setItem(STORED, JSON.stringify(details))
  } catch {
    // It will simply not be remembered.
  }
}
