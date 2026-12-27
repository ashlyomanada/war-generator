import { pad2 } from '../../shared/utils/week'

/**
 * Tolerantly parses a worksheet tab name into a normalized YYYY-MM-DD date string.
 * Handles:
 * - extra/leading/trailing/non-breaking spaces ("  2026-04-01  ")
 * - unpadded month/day ("2026-4-1", "2026-04-1")
 * - over-padded day/month with stray leading zero ("2026-09-010" -> "2026-09-10")
 * - "-" or "/" separators with optional surrounding spaces
 *
 * Returns null when the tab name cannot be safely parsed as a real calendar date.
 */
export function parseTabDate(rawName: string): string | null {
  if (typeof rawName !== 'string') return null

  const normalized = rawName.replace(/\u00a0/g, ' ').trim().replace(/\s+/g, ' ')
  if (!normalized) return null

  const match = /^(\d{4})\s*[-/]\s*(\d{1,3})\s*[-/]\s*(\d{1,3})$/.exec(normalized)
  if (!match) return null

  const year = Number.parseInt(match[1]!, 10)
  const month = Number.parseInt(match[2]!, 10)
  const day = Number.parseInt(match[3]!, 10)

  if (year < 1970 || year > 2100) return null
  if (month < 1 || month > 12) return null
  if (day < 1 || day > 31) return null

  const check = new Date(Date.UTC(year, month - 1, day))
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }

  return `${year}-${pad2(month)}-${pad2(day)}`
}
