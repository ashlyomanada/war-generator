import type { WeekOption } from '../types/war'

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
] as const

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
] as const

export function getMonthName(month: number): string {
  const name = MONTH_NAMES[month - 1]
  if (!name) {
    throw new Error(`Invalid month: ${month}. Expected 1–12.`)
  }
  return name
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatIsoDateUTC(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

export function parseIsoDateUTC(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) {
    throw new Error(`Invalid ISO date string: ${iso}`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const d = new Date(Date.UTC(year, month - 1, day))
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    throw new Error(`Calendar date out of range: ${iso}`)
  }
  return d
}

export function addDaysUTC(date: Date, days: number): Date {
  const d = new Date(date.getTime())
  d.setUTCDate(d.getUTCDate() + days)
  return d
}

/**
 * Returns the day of week in UTC where Monday = 1 ... Sunday = 7.
 */
export function getIsoWeekdayUTC(date: Date): number {
  const day = date.getUTCDay()
  return day === 0 ? 7 : day
}

export function isWeekdayIso(iso: string): boolean {
  const weekday = getIsoWeekdayUTC(parseIsoDateUTC(iso))
  return weekday >= 1 && weekday <= 5
}

/**
 * Formats a Monday–Friday period nicely, e.g.:
 * - Same month: "December 7–11, 2026"
 * - Cross month: "June 29 – July 3, 2026"
 * - Cross year: "December 28, 2026 – January 1, 2027"
 */
export function formatPeriodCovered(startIso: string, endIso: string): string {
  const start = parseIsoDateUTC(startIso)
  const end = parseIsoDateUTC(endIso)

  const sYear = start.getUTCFullYear()
  const sMonth = MONTH_NAMES[start.getUTCMonth()]
  const sDay = start.getUTCDate()

  const eYear = end.getUTCFullYear()
  const eMonth = MONTH_NAMES[end.getUTCMonth()]
  const eDay = end.getUTCDate()

  if (sYear === eYear && sMonth === eMonth) {
    return `${sMonth} ${sDay}–${eDay}, ${sYear}`
  }
  if (sYear === eYear) {
    return `${sMonth} ${sDay} – ${eMonth} ${eDay}, ${sYear}`
  }
  return `${sMonth} ${sDay}, ${sYear} – ${eMonth} ${eDay}, ${eYear}`
}

/**
 * Week rule:
 * - Week 1 is the week containing the month's first Monday.
 * - A week that crosses months belongs to Monday's month.
 * Therefore every Monday falling inside (year, month) defines a week of that month.
 */
export function getWeeksForMonth(year: number, month: number): WeekOption[] {
  if (!Number.isInteger(year) || year < 1970 || year > 2100) {
    throw new Error(`Invalid year: ${year}`)
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid month: ${month}`)
  }

  // Find first Monday of the month
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1))
  const firstWeekday = getIsoWeekdayUTC(firstOfMonth) // Mon=1 .. Sun=7
  const offsetToFirstMonday = firstWeekday === 1 ? 0 : 8 - firstWeekday
  let monday = addDaysUTC(firstOfMonth, offsetToFirstMonday)

  const weeks: WeekOption[] = []
  let weekNumber = 1

  while (monday.getUTCFullYear() === year && monday.getUTCMonth() === month - 1) {
    const friday = addDaysUTC(monday, 4)
    const sunday = addDaysUTC(monday, 6)
    const dates: string[] = []
    for (let i = 0; i < 5; i++) {
      dates.push(formatIsoDateUTC(addDaysUTC(monday, i)))
    }

    const mondayIso = formatIsoDateUTC(monday)
    const fridayIso = formatIsoDateUTC(friday)
    const sundayIso = formatIsoDateUTC(sunday)
    const periodCovered = formatPeriodCovered(mondayIso, fridayIso)

    const shortLabel =
      monday.getUTCMonth() === friday.getUTCMonth()
        ? `${SHORT_MONTH_NAMES[monday.getUTCMonth()]} ${monday.getUTCDate()}–${friday.getUTCDate()}`
        : `${SHORT_MONTH_NAMES[monday.getUTCMonth()]} ${monday.getUTCDate()} – ${SHORT_MONTH_NAMES[friday.getUTCMonth()]} ${friday.getUTCDate()}`

    weeks.push({
      weekNumber,
      monday: mondayIso,
      friday: fridayIso,
      sunday: sundayIso,
      dates,
      periodCovered,
      label: `Week ${weekNumber} (${shortLabel})`
    })

    monday = addDaysUTC(monday, 7)
    weekNumber++
  }

  return weeks
}

/**
 * Given any calendar date (YYYY-MM-DD), returns the month/year/weekNumber it belongs to
 * under the Monday-owns-the-week rule.
 */
export function getWeekAssignmentForDate(isoDate: string): {
  year: number
  month: number
  weekNumber: number
  monday: string
} {
  const date = parseIsoDateUTC(isoDate)
  const weekday = getIsoWeekdayUTC(date)
  const monday = addDaysUTC(date, -(weekday - 1))
  const year = monday.getUTCFullYear()
  const month = monday.getUTCMonth() + 1
  const weekNumber = Math.floor((monday.getUTCDate() - 1) / 7) + 1
  return {
    year,
    month,
    weekNumber,
    monday: formatIsoDateUTC(monday)
  }
}

/**
 * Generates WAR_{FullName}_{Month}_{Year}_WEEK_{N}.xlsx
 */
export function buildWarFilename(
  fullName: string,
  month: number,
  year: number,
  weekNumber: number
): string {
  const safeName = fullName
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')

  const namePart = safeName || 'Employee'
  const monthName = getMonthName(month)
  return `WAR_${namePart}_${monthName}_${year}_WEEK_${weekNumber}.xlsx`
}

/**
 * Sanitizes an optional user-provided filename while always ensuring a .xlsx extension.
 * Falls back to the default filename if the input is blank after sanitizing.
 */
export function resolveWarFilename(
  customFilename: string | undefined | null,
  fallbackFilename: string
): string {
  if (!customFilename) return fallbackFilename
  const cleaned = customFilename
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/\.+$/g, '')
    .replace(/^_|_$/g, '')

  if (!cleaned) return fallbackFilename
  if (cleaned.toLowerCase().endsWith('.xlsx')) {
    const stem = cleaned.slice(0, -5).replace(/[._\s]+$/g, '')
    return stem ? `${stem}.xlsx` : fallbackFilename
  }
  return `${cleaned}.xlsx`
}
