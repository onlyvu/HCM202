import { randomInt } from 'node:crypto'

/**
 * Generates a 6-digit numeric classroom PIN (100000–999999) not present in `activePins`.
 */
export function generateUniqueRoomPin(activePins: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 500; attempt++) {
    const candidate = String(randomInt(100000, 1000000))
    if (!activePins.has(candidate)) {
      return candidate
    }
  }
  throw new Error('Unable to allocate unique 6-digit PIN')
}
