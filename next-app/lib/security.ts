import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'

export const PBKDF2_ROUNDS = 200_000
export const SESSION_DAYS = 14

export function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

export function hashPassword(password: string, salt?: Buffer): string {
  const s = salt ?? randomBytes(16)
  const digest = pbkdf2Sync(password, s, PBKDF2_ROUNDS, 32, 'sha256')
  return `pbkdf2_sha256$${PBKDF2_ROUNDS}$${s.toString('hex')}$${digest.toString('hex')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [algo, roundsS, saltHex, digestHex] = stored.split('$', 4)
    if (algo !== 'pbkdf2_sha256') return false
    const rounds = Number(roundsS)
    if (!Number.isFinite(rounds) || rounds <= 0) return false
    const salt = Buffer.from(saltHex, 'hex')
    const expected = Buffer.from(digestHex, 'hex')
    const actual = pbkdf2Sync(password, salt, rounds, expected.length, 'sha256')
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

export function generateToken(): string {
  return randomBytes(32).toString('base64url')
}

export function sessionExpiryIso(): string {
  const d = new Date()
  d.setDate(d.getDate() + SESSION_DAYS)
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex')
}
