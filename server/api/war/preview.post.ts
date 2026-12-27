import { createError, defineEventHandler, readBody } from 'h3'
import type { WarPreviewRequest } from '../../../shared/types/war'
import { getWeeksForMonth } from '../../../shared/utils/week'
import { fetchGoogleSheetXlsx, GoogleSheetError } from '../../utils/googleSheets'
import { parseWarWorkbook } from '../../utils/warParser'

export default defineEventHandler(async (event) => {
  const body = await readBody<Partial<WarPreviewRequest>>(event)

  const sheetUrl = typeof body?.sheetUrl === 'string' ? body.sheetUrl.trim() : ''
  const sheetName = typeof body?.sheetName === 'string' ? body.sheetName.trim() : ''
  const month = Number(body?.month)
  const year = Number(body?.year)
  const weekNumber = Number(body?.weekNumber)
  const weekOverride =
    body?.weekOverride === null || body?.weekOverride === undefined || body?.weekOverride === ('' as unknown)
      ? null
      : Number(body.weekOverride)

  if (!sheetName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please enter your name as it appears in the sheet.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid month. Choose a value from 1 to 12.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (!Number.isInteger(year) || year < 1970 || year > 2100) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid year.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  const weeks = getWeeksForMonth(year, month)
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > weeks.length) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid week number for this month (expected 1–${weeks.length}).`,
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (weekOverride !== null && (!Number.isInteger(weekOverride) || weekOverride < 1 || weekOverride > 53)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Week override must be a positive integer.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  try {
    const { spreadsheetId, buffer } = await fetchGoogleSheetXlsx(sheetUrl)
    return await parseWarWorkbook({
      buffer,
      sheetName,
      month,
      year,
      weekNumber,
      weekOverride,
      spreadsheetId,
      sourceType: 'google_sheet'
    })
  } catch (err) {
    if (err instanceof GoogleSheetError) {
      throw createError({
        statusCode: err.statusCode,
        statusMessage: err.message,
        data: { code: err.code }
      })
    }
    const message = err instanceof Error ? err.message : 'Failed to parse spreadsheet.'
    throw createError({
      statusCode: 500,
      statusMessage: message,
      data: { code: 'SHEET_FETCH_FAILED' }
    })
  }
})
