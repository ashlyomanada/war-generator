import { createError, defineEventHandler, readBody } from 'h3'
import { fetchGoogleSheetXlsx, GoogleSheetError } from '../../utils/googleSheets'
import { extractAvailableWeeksForUser } from '../../utils/warParser'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ sheetUrl?: string; sheetName?: string }>(event)
  const sheetUrl = typeof body?.sheetUrl === 'string' ? body.sheetUrl.trim() : ''
  const sheetName = typeof body?.sheetName === 'string' ? body.sheetName.trim() : ''

  if (!sheetName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please select or enter your name in the sheet.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  try {
    const { spreadsheetId, buffer } = await fetchGoogleSheetXlsx(sheetUrl)
    return await extractAvailableWeeksForUser({
      buffer,
      sheetName,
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
    const message = err instanceof Error ? err.message : 'Failed to load weeks from spreadsheet.'
    throw createError({
      statusCode: 500,
      statusMessage: message,
      data: { code: 'SHEET_FETCH_FAILED' }
    })
  }
})
