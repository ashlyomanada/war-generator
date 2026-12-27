import { createError, defineEventHandler, readMultipartFormData } from 'h3'
import { isZipBuffer } from '../../utils/googleSheets'
import { extractAvailableWeeksForUser } from '../../utils/warParser'

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  if (!parts || parts.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please attach an .xlsx file.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  const filePart = parts.find((p) => p.name === 'file')
  const namePart = parts.find((p) => p.name === 'sheetName')
  const sheetName = namePart ? namePart.data.toString('utf8').trim() : ''

  if (!filePart || filePart.data.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please attach an .xlsx file.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (!sheetName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please select or enter your name in the sheet.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (!isZipBuffer(filePart.data)) {
    throw createError({
      statusCode: 422,
      statusMessage: 'The uploaded file is not a valid .xlsx workbook.',
      data: { code: 'NOT_XLSX' }
    })
  }

  try {
    return await extractAvailableWeeksForUser({
      buffer: filePart.data,
      sheetName,
      spreadsheetId: null,
      sourceType: 'uploaded_xlsx'
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to read weeks from uploaded .xlsx file.'
    throw createError({
      statusCode: 422,
      statusMessage: message,
      data: { code: 'NOT_XLSX' }
    })
  }
})
