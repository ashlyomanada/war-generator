/**
 * Parses "HH:mm" or "HH:mm:ss" into minutes since midnight.
 * Returns null if blank or invalid.
 */
export function parseTimeToMinutes(timeStr: string): number | null {
  const trimmed = timeStr.trim()
  if (!trimmed) return null

  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed)
  if (!match) return null

  const hours = Number.parseInt(match[1]!, 10)
  const minutes = Number.parseInt(match[2]!, 10)
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return null
  }

  return hours * 60 + minutes + seconds / 60
}

/**
 * Calculates working hours between startTime and endTime.
 * Deducts a 1-hour lunch break when the raw span is at least 6 hours
 * (so 08:00 -> 17:00 yields 8 hours, matching the standard WAR sheet).
 * Returns null if either time is missing/invalid or end <= start.
 */
export function calculateWorkingHours(startTime: string, endTime: string): number | null {
  const start = parseTimeToMinutes(startTime)
  const end = parseTimeToMinutes(endTime)
  if (start === null || end === null || end <= start) return null

  const rawHours = (end - start) / 60
  const adjusted = rawHours >= 6 ? rawHours - 1 : rawHours
  return Math.round(adjusted * 100) / 100
}
