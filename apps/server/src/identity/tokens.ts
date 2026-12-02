import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const MSSV_REGEX = /^[A-Z0-9]{6,12}$/

export function normalizeMssv(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toUpperCase()
  return MSSV_REGEX.test(normalized) ? normalized : null
}

export function normalizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().replace(/\s+/g, ' ')
  if (normalized.length < 2 || normalized.length > 40) return null
  return normalized
}

export function assignUniqueDisplayName(
  baseName: string,
  existingDisplayNames: ReadonlyArray<string>,
): string {
  const taken = new Set(existingDisplayNames.map((n) => n.toLocaleLowerCase('vi')))
  if (!taken.has(baseName.toLocaleLowerCase('vi'))) {
    return baseName
  }
  let suffix = 2
  while (taken.has(`${baseName} (${suffix})`.toLocaleLowerCase('vi'))) {
    suffix += 1
  }
  return `${baseName} (${suffix})`
}

export function generateOpaqueToken(bytes = 24): string {
  return randomBytes(bytes).toString('base64url')
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateRecoveryCode(length = 8): string {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += RECOVERY_ALPHABET[(bytes[i] ?? 0) % RECOVERY_ALPHABET.length]
  }
  return out
}

export function hashSecretToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex')
}

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt ?? randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex) return false
  const actualBuf = scryptSync(password, salt, 64)
  const expectedBuf = Buffer.from(expectedHex, 'hex')
  if (actualBuf.length !== expectedBuf.length) return false
  return timingSafeEqual(actualBuf, expectedBuf)
}
