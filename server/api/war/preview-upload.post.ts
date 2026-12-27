import { createError, defineEventHandler, readMultipartFormData } from 'h3'
import { getWeeksForMonth } from '../../../shared/utils/week'
import { isZipBuffer } from '../../utils/googleSheets'
import { parseWarWorkbook } from '../../utils/warParser'

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  if (!parts || parts.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please attach an .xlsx file.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  const fields = new Map<string, string>()
  let fileBuffer: Buffer | null = null
  let fileName = ''

  for (const part of parts) {
    if (!part.name) continue
    if (part.name === 'file') {
      fileBuffer = part.data
      fileName = part.filename || ''
    } else {
      fields.set(part.name, part.data.toString('utf8').trim())
    }
  }

  if (!fileBuffer || fileBuffer.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please upload a valid .xlsx file.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (fileName && !fileName.toLowerCase().endsWith('.xlsx')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Only .xlsx files are supported.',
      data: { code: 'NOT_XLSX' }
    })
  }

  if (!isZipBuffer(fileBuffer)) {
    throw createError({
      statusCode: 422,
      statusMessage: 'The uploaded file is not a valid .xlsx workbook.',
      data: { code: 'NOT_XLSX' }
    })
  }

  const sheetName = fields.get('sheetName') || ''
  const month = Number(fields.get('month'))
  const year = Number(fields.get('year'))
  const weekNumber = Number(fields.get('weekNumber'))
  const rawOverride = fields.get('weekOverride') || ''
  const weekOverride = rawOverride ? Number(rawOverride) : null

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
      statusMessage: 'Invalid month.',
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
    return await parseWarWorkbook({
      buffer: fileBuffer,
      sheetName,
      month,
      year,
      weekNumber,
      weekOverride,
      spreadsheetId: null,
      sourceType: 'uploaded_xlsx'
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to read uploaded .xlsx file.'
    throw createError({
      statusCode: 422,
      statusMessage: message,
      data: { code: 'NOT_XLSX' }
    })
  }
})
