export interface GoogleSheetFetchResult {
  spreadsheetId: string
  buffer: Buffer
}

export class GoogleSheetError extends Error {
  constructor(
    public readonly code: 'INVALID_SHEET_URL' | 'ACCESS_DENIED' | 'NOT_XLSX' | 'SHEET_FETCH_FAILED',
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message)
    this.name = 'GoogleSheetError'
  }
}

const SPREADSHEET_ID_PATTERN = /^\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})(?:\/|$)/

/**
 * Strictly validates that the provided URL is a Google Sheets URL and extracts the spreadsheet ID.
 * Only https://docs.google.com/spreadsheets/d/{ID}... (or http upgraded check rejected -> https only) is accepted.
 */
export function extractSpreadsheetId(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new GoogleSheetError('INVALID_SHEET_URL', 'Please enter a Google Sheets link.', 400)
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new GoogleSheetError(
      'INVALID_SHEET_URL',
      'Invalid URL. Please paste a valid Google Sheets link (https://docs.google.com/spreadsheets/d/...).',
      400
    )
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
    throw new GoogleSheetError(
      'INVALID_SHEET_URL',
      'Only Google Sheets links (https://docs.google.com/spreadsheets/d/...) are accepted.',
      400
    )
  }

  const match = SPREADSHEET_ID_PATTERN.exec(parsed.pathname)
  if (!match || !match[1]) {
    throw new GoogleSheetError(
      'INVALID_SHEET_URL',
      'Could not find a spreadsheet ID in that Google Sheets link.',
      400
    )
  }

  return match[1]
}

export function buildExportUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=xlsx`
}

/**
 * Checks whether a buffer starts with the ZIP magic bytes ("PK") used by .xlsx files.
 */
export function isZipBuffer(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b
}

const CACHE_TTL_MS = 2 * 60 * 1000 // 2 minutes
const workbookCache = new Map<string, { buffer: Buffer; expiresAt: number }>()

/**
 * Downloads the Google Sheet as .xlsx from its export endpoint.
 * Caches the raw workbook bytes briefly per spreadsheetId so consecutive
 * name/week/preview calls feel instant without re-downloading.
 * Throws GoogleSheetError with code ACCESS_DENIED if Google denies access or redirects to login.
 */
export async function fetchGoogleSheetXlsx(
  rawUrl: string,
  options: { bypassCache?: boolean } = {}
): Promise<GoogleSheetFetchResult> {
  const spreadsheetId = extractSpreadsheetId(rawUrl)

  if (!options.bypassCache) {
    const cached = workbookCache.get(spreadsheetId)
    if (cached && cached.expiresAt > Date.now()) {
      return { spreadsheetId, buffer: cached.buffer }
    }
  }

  const exportUrl = buildExportUrl(spreadsheetId)

  let response: Response
  try {
    response = await fetch(exportUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream'
      }
    })
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error'
    throw new GoogleSheetError(
      'SHEET_FETCH_FAILED',
      `Failed to reach Google Sheets: ${detail}. You can upload the downloaded .xlsx file instead.`,
      502
    )
  }

  if (response.status === 401 || response.status === 403) {
    throw new GoogleSheetError(
      'ACCESS_DENIED',
      'Access to this Google Sheet was denied. Make sure link sharing is enabled ("Anyone with the link can view"), or upload the downloaded .xlsx file instead.',
      403
    )
  }

  if (response.status === 404) {
    throw new GoogleSheetError(
      'SHEET_FETCH_FAILED',
      'Spreadsheet not found. Double-check the link or upload the downloaded .xlsx file instead.',
      404
    )
  }

  if (!response.ok) {
    throw new GoogleSheetError(
      'SHEET_FETCH_FAILED',
      `Google Sheets returned HTTP ${response.status}. You can upload the downloaded .xlsx file instead.`,
      502
    )
  }

  // Google redirects private sheets to accounts.google.com/ServiceLogin with HTTP 200 HTML
  const finalUrl = response.url || ''
  if (finalUrl.includes('accounts.google.com')) {
    throw new GoogleSheetError(
      'ACCESS_DENIED',
      'This Google Sheet requires sign-in. Download it as .xlsx from Google Sheets and upload it below.',
      403
    )
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  const arrayBuffer = await response.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  if (contentType.includes('text/html')) {
    throw new GoogleSheetError(
      'ACCESS_DENIED',
      'Google Sheets returned a sign-in or access page instead of an .xlsx file. Download it as .xlsx and upload it below.',
      403
    )
  }

  if (!isZipBuffer(buffer)) {
    throw new GoogleSheetError(
      'NOT_XLSX',
      'The downloaded file is not a valid .xlsx workbook. Try downloading it manually from Google Sheets and uploading it below.',
      422
    )
  }

  workbookCache.set(spreadsheetId, {
    buffer,
    expiresAt: Date.now() + CACHE_TTL_MS
  })

  return { spreadsheetId, buffer }
}
