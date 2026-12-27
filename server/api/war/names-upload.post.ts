import { createError, defineEventHandler, readMultipartFormData } from 'h3'
import { isZipBuffer } from '../../utils/googleSheets'
import { extractUniqueNamesFromWorkbook } from '../../utils/warParser'

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const filePart = parts?.find((p) => p.name === 'file')

  if (!filePart || filePart.data.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please attach an .xlsx file.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (filePart.filename && !filePart.filename.toLowerCase().endsWith('.xlsx')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Only .xlsx files are supported.',
      data: { code: 'NOT_XLSX' }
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
    return await extractUniqueNamesFromWorkbook({
      buffer: filePart.data,
      spreadsheetId: null,
      sourceType: 'uploaded_xlsx'
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to read names from uploaded .xlsx file.'
    throw createError({
      statusCode: 422,
      statusMessage: message,
      data: { code: 'NOT_XLSX' }
    })
  }
})
