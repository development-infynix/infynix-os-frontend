import { INDIAN_STATES } from './organisation'

const SHAPE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** The last character of a GSTIN, worked out from the first 14. Same as the backend's `organisation.rules.ts`. */
function checkChar(first14: string): string {
  let sum = 0
  for (let i = 0; i < 14; i++) {
    const product = DIGITS.indexOf(first14[i]) * (i % 2 ? 2 : 1)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return DIGITS[(36 - (sum % 36)) % 36]
}

/** The state a GSTIN starts with, once its first two digits name one. */
export const gstinState = (gstin: string) => {
  const code = gstin.trim().slice(0, 2)
  return INDIAN_STATES.some((state) => state.code === code) ? code : null
}

/** What's wrong with a customer's GSTIN; null when it's fine (or blank). */
export function gstinProblem(value: string, stateCode: string): string | null {
  const gstin = value.trim().toUpperCase()
  if (!gstin) return null
  if (!SHAPE.test(gstin)) return 'A GSTIN is 15 characters, like 32ABCDE1234F1Z5'
  if (checkChar(gstin) !== gstin[14]) return 'Check the GSTIN: its last character doesn’t match'
  if (stateCode && gstin.slice(0, 2) !== stateCode) return 'The GSTIN belongs to another state'
  return gstinState(gstin) ? null : 'The GSTIN starts with an unknown state'
}
