import { createError, defineEventHandler, readBody } from 'h3'
import { fetchGoogleSheetXlsx, GoogleSheetError } from '../../utils/googleSheets'
import { extractUniqueNamesFromWorkbook } from '../../utils/warParser'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ sheetUrl?: string }>(event)
  const sheetUrl = typeof body?.sheetUrl === 'string' ? body.sheetUrl.trim() : ''

  try {
    const { spreadsheetId, buffer } = await fetchGoogleSheetXlsx(sheetUrl)
    return await extractUniqueNamesFromWorkbook({
      buffer,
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
    const message = err instanceof Error ? err.message : 'Failed to load names from spreadsheet.'
    throw createError({
      statusCode: 500,
      statusMessage: message,
      data: { code: 'SHEET_FETCH_FAILED' }
    })
  }
})
