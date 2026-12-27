import ExcelJS from 'exceljs'
import type {
  AvailableWeekSummary,
  DuplicateDateTab,
  WarEntry,
  WarNamesResponse,
  WarPreviewResponse,
  WarWeeksResponse
} from '../../shared/types/war'
import { cleanActivityDescription } from '../../shared/utils/descriptionCleaner'
import {
  addDaysUTC,
  formatIsoDateUTC,
  formatPeriodCovered,
  getMonthName,
  getWeekAssignmentForDate,
  getWeeksForMonth,
  isWeekdayIso,
  parseIsoDateUTC
} from '../../shared/utils/week'
import { parseTabDate } from './tabDateParser'

interface ExtractedDayTab {
  date: string
  tabName: string
  matched: boolean
  lastActivities: string
  todayActivities: string
}

export interface ParseWarOptions {
  buffer: Buffer
  sheetName: string
  month: number
  year: number
  weekNumber: number
  weekOverride?: number | null
  spreadsheetId: string | null
  sourceType: 'google_sheet' | 'uploaded_xlsx'
}

/**
 * Safely converts any ExcelJS cell value (string, rich text, formula result, hyperlink, etc.)
 * into a trimmed string without throwing or returning "[object Object]".
 */
export function cellToText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value.replace(/\r\n/g, '\n').trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim()
  if (value instanceof Date) return value.toISOString().slice(0, 10)

  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('')
        .replace(/\r\n/g, '\n')
        .trim()
    }
    if ('result' in value) {
      return cellToText(value.result as ExcelJS.CellValue)
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text.replace(/\r\n/g, '\n').trim()
    }
    if ('error' in value) {
      return ''
    }
  }

  return ''
}

function normalizePersonName(value: string): string {
  return value.replace(/\u00a0/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Finds the matching row for the target person by checking Column A only.
 * Never returns any other person's row content.
 *
 * Strategy:
 * 1. Exact normalized match (case-insensitive)
 * 2. Unique whole-word match (e.g. "Ashly" matches "Ashly Omanada" only if unique)
 */
function extractUserRowFromWorksheet(
  ws: ExcelJS.Worksheet,
  targetName: string
): { matched: boolean; lastActivities: string; todayActivities: string } {
  const normalizedTarget = normalizePersonName(targetName)
  if (!normalizedTarget) {
    return { matched: false, lastActivities: '', todayActivities: '' }
  }

  const wordRegex = new RegExp(`\\b${escapeRegExp(normalizedTarget)}\\b`, 'i')
  let exactRowNumber: number | null = null
  const wordMatchRows: number[] = []

  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const colAText = normalizePersonName(cellToText(row.getCell(1).value))
    if (!colAText) return

    if (colAText === normalizedTarget) {
      if (exactRowNumber === null) {
        exactRowNumber = rowNumber
      }
    } else if (wordRegex.test(colAText)) {
      wordMatchRows.push(rowNumber)
    }
  })

  const chosenRowNumber =
    exactRowNumber !== null
      ? exactRowNumber
      : wordMatchRows.length === 1
        ? wordMatchRows[0]!
        : null

  if (chosenRowNumber === null) {
    return { matched: false, lastActivities: '', todayActivities: '' }
  }

  const row = ws.getRow(chosenRowNumber)
  return {
    matched: true,
    // Column B = Last Activities, Column C = Today's Activities
    lastActivities: cellToText(row.getCell(2).value),
    todayActivities: cellToText(row.getCell(3).value)
  }
}

function diffDaysUTC(earlierIso: string, laterIso: string): number {
  const msPerDay = 86_400_000
  return Math.round(
    (parseIsoDateUTC(laterIso).getTime() - parseIsoDateUTC(earlierIso).getTime()) / msPerDay
  )
}

/**
 * Finds the next working-day tab strictly after targetDateIso within maxGapDays.
 */
function findNextWorkingDayTab(
  sortedDates: string[],
  tabByDate: Map<string, ExtractedDayTab>,
  targetDateIso: string,
  maxGapDays = 7
): ExtractedDayTab | null {
  for (const candidate of sortedDates) {
    if (candidate <= targetDateIso) continue
    if (!isWeekdayIso(candidate)) continue
    const gap = diffDaysUTC(targetDateIso, candidate)
    if (gap > maxGapDays) return null
    const tab = tabByDate.get(candidate)
    if (tab) return tab
  }
  return null
}

const IGNORED_HEADER_NAMES = new Set([
  'name',
  'full name',
  'employee',
  'employee name',
  'member',
  'staff',
  'dev/qa',
  'dev / qa',
  'developer',
  'qa',
  'column 1',
  'col 1',
  'person',
  'assigned to'
])

function cleanCandidateName(raw: string): string | null {
  const cleaned = raw.replace(/\u00a0/g, ' ').trim().replace(/\s+/g, ' ')
  if (!cleaned) return null
  if (cleaned.includes('\n') || cleaned.length > 60) return null
  if (/^[\d\W_]+$/.test(cleaned)) return null
  if (IGNORED_HEADER_NAMES.has(cleaned.toLowerCase())) return null
  return cleaned
}

/**
 * Extracts unique, cleaned names from Column A across all date-named tabs.
 * Only Column A is inspected — activity columns (B/C) are never read or returned.
 */
export async function extractUniqueNamesFromWorkbook(options: {
  buffer: Buffer
  spreadsheetId: string | null
  sourceType: 'google_sheet' | 'uploaded_xlsx'
}): Promise<WarNamesResponse> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(Uint8Array.from(options.buffer).buffer)

  const unparsedTabs: string[] = []
  let totalParsedDateTabs = 0

  // key (lowercase) -> Map<exactCasing, count>
  const countsByNormalized = new Map<string, Map<string, number>>()

  for (const ws of workbook.worksheets) {
    const parsedDate = parseTabDate(ws.name)
    if (!parsedDate) {
      unparsedTabs.push(ws.name)
      continue
    }
    totalParsedDateTabs++

    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return // skip header row
      const rawText = cellToText(row.getCell(1).value)
      const cleaned = cleanCandidateName(rawText)
      if (!cleaned) return

      const key = cleaned.toLowerCase()
      let variants = countsByNormalized.get(key)
      if (!variants) {
        variants = new Map<string, number>()
        countsByNormalized.set(key, variants)
      }
      variants.set(cleaned, (variants.get(cleaned) ?? 0) + 1)
    })
  }

  const names: string[] = []
  for (const variants of countsByNormalized.values()) {
    let bestName = ''
    let bestCount = -1
    for (const [variant, count] of variants.entries()) {
      if (count > bestCount) {
        bestCount = count
        bestName = variant
      }
    }
    if (bestName) names.push(bestName)
  }

  names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))

  return {
    spreadsheetId: options.spreadsheetId,
    sourceType: options.sourceType,
    names,
    totalParsedDateTabs,
    unparsedTabs
  }
}

/**
 * Lists all weeks represented in the workbook along with how many entries exist
 * for the requested sheetName. Sorted newest-first; picks the latest week that
 * actually has non-empty entries as latestWeekWithEntries.
 */
export async function extractAvailableWeeksForUser(options: {
  buffer: Buffer
  sheetName: string
  spreadsheetId: string | null
  sourceType: 'google_sheet' | 'uploaded_xlsx'
}): Promise<WarWeeksResponse> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(Uint8Array.from(options.buffer).buffer)

  const unparsedTabs: string[] = []
  const tabByDate = new Map<string, ExtractedDayTab>()

  for (const ws of workbook.worksheets) {
    const parsedDate = parseTabDate(ws.name)
    if (!parsedDate) {
      unparsedTabs.push(ws.name)
      continue
    }

    const extracted = extractUserRowFromWorksheet(ws, options.sheetName)
    const existing = tabByDate.get(parsedDate)
    if (!existing || (!existing.matched && extracted.matched)) {
      tabByDate.set(parsedDate, {
        date: parsedDate,
        tabName: ws.name,
        matched: extracted.matched,
        lastActivities: extracted.lastActivities,
        todayActivities: extracted.todayActivities
      })
    }
  }

  const sortedDates = Array.from(tabByDate.keys()).sort()
  const weekBuckets = new Map<string, AvailableWeekSummary>()

  for (const dateIso of sortedDates) {
    const assignment = getWeekAssignmentForDate(dateIso)
    const key = assignment.monday

    let bucket = weekBuckets.get(key)
    if (!bucket) {
      const mondayDate = parseIsoDateUTC(assignment.monday)
      const fridayIso = formatIsoDateUTC(addDaysUTC(mondayDate, 4))
      const periodCovered = formatPeriodCovered(assignment.monday, fridayIso)
      const monthName = getMonthName(assignment.month)
      bucket = {
        year: assignment.year,
        month: assignment.month,
        weekNumber: assignment.weekNumber,
        monday: assignment.monday,
        friday: fridayIso,
        periodCovered,
        label: `${periodCovered} (${monthName} Week ${assignment.weekNumber})`,
        matchedDayCount: 0,
        entryCount: 0,
        hasEntries: false
      }
      weekBuckets.set(key, bucket)
    }

    if (!isWeekdayIso(dateIso)) continue

    const currentTab = tabByDate.get(dateIso)
    if (!currentTab || !currentTab.matched) continue

    bucket.matchedDayCount++

    const nextTab = findNextWorkingDayTab(sortedDates, tabByDate, dateIso, 7)
    const hasLastFromNext = Boolean(nextTab && nextTab.matched && nextTab.lastActivities)
    const hasToday = Boolean(currentTab.todayActivities)

    if (hasLastFromNext || hasToday) {
      bucket.entryCount++
      bucket.hasEntries = true
    }
  }

  const weeks = Array.from(weekBuckets.values()).sort((a, b) => b.monday.localeCompare(a.monday))
  const latestWeekWithEntries =
    weeks.find((w) => w.entryCount > 0) ?? weeks.find((w) => w.matchedDayCount > 0) ?? null

  return {
    spreadsheetId: options.spreadsheetId,
    sourceType: options.sourceType,
    sheetName: options.sheetName.trim(),
    weeks,
    latestWeekWithEntries,
    totalParsedDateTabs: sortedDates.length,
    unparsedTabs
  }
}

export async function parseWarWorkbook(options: ParseWarOptions): Promise<WarPreviewResponse> {
  const {
    buffer,
    sheetName,
    month,
    year,
    weekNumber,
    weekOverride,
    spreadsheetId,
    sourceType
  } = options

  const weeks = getWeeksForMonth(year, month)
  const selectedWeek = weeks.find((w) => w.weekNumber === weekNumber)
  if (!selectedWeek) {
    throw new Error(`Week ${weekNumber} is out of range for ${year}-${month} (1–${weeks.length}).`)
  }

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(Uint8Array.from(buffer).buffer)

  const unparsedTabs: string[] = []
  const tabNamesByDate = new Map<string, string[]>()
  const tabByDate = new Map<string, ExtractedDayTab>()

  for (const ws of workbook.worksheets) {
    const parsedDate = parseTabDate(ws.name)
    if (!parsedDate) {
      unparsedTabs.push(ws.name)
      continue
    }

    const list = tabNamesByDate.get(parsedDate) ?? []
    list.push(ws.name)
    tabNamesByDate.set(parsedDate, list)

    // If duplicate date tabs exist, keep the first one that has a matched row (or the first overall)
    const extracted = extractUserRowFromWorksheet(ws, sheetName)
    const existing = tabByDate.get(parsedDate)
    if (!existing || (!existing.matched && extracted.matched)) {
      tabByDate.set(parsedDate, {
        date: parsedDate,
        tabName: ws.name,
        matched: extracted.matched,
        lastActivities: extracted.lastActivities,
        todayActivities: extracted.todayActivities
      })
    }
  }

  const duplicateTabs: DuplicateDateTab[] = []
  for (const [date, tabs] of tabNamesByDate.entries()) {
    if (tabs.length > 1) {
      duplicateTabs.push({ date, tabs })
    }
  }
  duplicateTabs.sort((a, b) => a.date.localeCompare(b.date))

  const sortedDates = Array.from(tabByDate.keys()).sort()
  let anyMatchedRow = false

  const entries: WarEntry[] = selectedWeek.dates.map((dateIso) => {
    const currentTab = tabByDate.get(dateIso) ?? null
    const nextTab = findNextWorkingDayTab(sortedDates, tabByDate, dateIso, 7)

    if (currentTab?.matched) {
      anyMatchedRow = true
    }

    // If this date has no tab at all or your name is not on it, leave blank and flag
    // (avoids duplicating the previous day's work onto a missing day / holiday / leave day).
    if (!currentTab) {
      return {
        date: dateIso,
        description: '',
        startTime: '',
        endTime: '',
        duration: null,
        remarks: '',
        source: 'missing',
        sourceTab: null,
        needsReview: true,
        isMissing: true,
        note: 'No tab found for this date'
      }
    }

    if (!currentTab.matched) {
      return {
        date: dateIso,
        description: '',
        startTime: '',
        endTime: '',
        duration: null,
        remarks: '',
        source: 'missing',
        sourceTab: currentTab.tabName,
        needsReview: true,
        isMissing: true,
        note: `Name "${sheetName.trim()}" not found in tab "${currentTab.tabName}"`
      }
    }

    // Rule 1: Use "Last Activities" from the next working day's tab
    if (nextTab && nextTab.matched && nextTab.lastActivities) {
      return {
        date: dateIso,
        description: cleanActivityDescription(nextTab.lastActivities),
        startTime: '08:00',
        endTime: '17:00',
        duration: 8,
        remarks: '',
        source: 'next_day_last',
        sourceTab: nextTab.tabName,
        needsReview: false,
        isMissing: false,
        note: `From "${nextTab.tabName}" (Last Activities)`,
        dayType: 'work'
      }
    }

    // Rule 2: Fall back to that date's "Today's Activities" and flag for review
    if (currentTab.todayActivities) {
      const reason = !nextTab
        ? 'no next working day tab yet'
        : !nextTab.matched
          ? `name not found in "${nextTab.tabName}"`
          : `Last Activities empty in "${nextTab.tabName}"`

      return {
        date: dateIso,
        description: cleanActivityDescription(currentTab.todayActivities),
        startTime: '08:00',
        endTime: '17:00',
        duration: 8,
        remarks: '',
        source: 'same_day_today',
        sourceTab: currentTab.tabName,
        needsReview: true,
        isMissing: false,
        note: `Needs review: used Today's Activities (${reason})`,
        dayType: 'work'
      }
    }

    // Rule 3: Tab and row exist, but both next-day Last Activities and same-day Today's Activities are empty
    const missingReason = nextTab
      ? `Empty Today's Activities in "${currentTab.tabName}" and no Last Activities in "${nextTab.tabName}"`
      : `Empty Today's Activities in "${currentTab.tabName}" and no next working day tab yet`

    return {
      date: dateIso,
      description: '',
      startTime: '',
      endTime: '',
      duration: null,
      remarks: '',
      source: 'missing',
      sourceTab: currentTab.tabName,
      needsReview: true,
      isMissing: true,
      note: missingReason
    }
  })

  const totalHours = entries.reduce(
    (sum, item) => sum + (typeof item.duration === 'number' && Number.isFinite(item.duration) ? item.duration : 0),
    0
  )

  const effectiveWeekNumber =
    typeof weekOverride === 'number' && Number.isInteger(weekOverride) && weekOverride > 0
      ? weekOverride
      : weekNumber

  const periodCovered = formatPeriodCovered(
    selectedWeek.dates[0]!,
    selectedWeek.dates[selectedWeek.dates.length - 1]!
  )

  return {
    spreadsheetId,
    sourceType,
    month,
    year,
    weekNumber,
    effectiveWeekNumber,
    periodCovered,
    weekDates: selectedWeek.dates,
    entries,
    totalHours,
    unparsedTabs,
    duplicateTabs,
    matchedRowFound: anyMatchedRow,
    totalParsedDateTabs: sortedDates.length
  }
}
