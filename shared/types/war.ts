export type ActivitySource = 'next_day_last' | 'same_day_today' | 'missing'

export type DayType = 'work' | 'holiday' | 'leave'

export interface WarEntry {
  /** Normalized ISO date string YYYY-MM-DD */
  date: string
  /** Accomplishment description (empty string when missing) */
  description: string
  /** Start time as HH:mm (empty string when missing) */
  startTime: string
  /** End time as HH:mm (empty string when missing) */
  endTime: string
  /** Numeric duration in hours (null when missing) */
  duration: number | null
  /** Optional remarks */
  remarks: string
  /** Where the description came from */
  source: ActivitySource
  /** Tab name the text was read from, if any */
  sourceTab: string | null
  /** True when fell back to Today's Activities or otherwise needs user review */
  needsReview: boolean
  /** True when no data was found for this date */
  isMissing: boolean
  /** Human-readable status explanation */
  note: string
  /** Optional user-selected day classification */
  dayType?: DayType
}

export interface DuplicateDateTab {
  date: string
  tabs: string[]
}

export interface WarPreviewRequest {
  sheetUrl: string
  sheetName: string
  month: number // 1-12
  year: number
  weekNumber: number
  /** Optional override for the week number displayed in the filename */
  weekOverride?: number | null
}

export interface WarPreviewResponse {
  spreadsheetId: string | null
  sourceType: 'google_sheet' | 'uploaded_xlsx'
  month: number
  year: number
  weekNumber: number
  effectiveWeekNumber: number
  periodCovered: string
  weekDates: string[] // Mon-Fri YYYY-MM-DD
  entries: WarEntry[]
  totalHours: number
  unparsedTabs: string[]
  duplicateTabs: DuplicateDateTab[]
  matchedRowFound: boolean
  totalParsedDateTabs: number
}

export interface WarExportRequest {
  fullName: string
  position: string
  month: number // 1-12
  year: number
  weekNumber: number
  periodCovered: string
  /** Optional custom download filename (defaults to WAR_{FullName}_{Month}_{Year}_WEEK_{N}.xlsx) */
  customFilename?: string
  entries: Array<{
    date: string
    description: string
    startTime: string
    endTime: string
    duration: number | null
    remarks: string
  }>
}

export interface WeekOption {
  weekNumber: number
  monday: string // YYYY-MM-DD
  friday: string // YYYY-MM-DD
  sunday: string // YYYY-MM-DD
  dates: string[] // Mon-Fri YYYY-MM-DD
  periodCovered: string
  label: string
}

export type WarApiErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_SHEET_URL'
  | 'ACCESS_DENIED'
  | 'NOT_XLSX'
  | 'SHEET_FETCH_FAILED'
  | 'TEMPLATE_MISSING'
  | 'EXPORT_FAILED'

export interface WarNamesResponse {
  spreadsheetId: string | null
  sourceType: 'google_sheet' | 'uploaded_xlsx'
  names: string[]
  totalParsedDateTabs: number
  unparsedTabs: string[]
}

export interface AvailableWeekSummary {
  year: number
  month: number
  weekNumber: number
  monday: string
  friday: string
  periodCovered: string
  label: string
  matchedDayCount: number
  entryCount: number
  hasEntries: boolean
}

export interface WarWeeksResponse {
  spreadsheetId: string | null
  sourceType: 'google_sheet' | 'uploaded_xlsx'
  sheetName: string
  weeks: AvailableWeekSummary[]
  latestWeekWithEntries: AvailableWeekSummary | null
  totalParsedDateTabs: number
  unparsedTabs: string[]
}
