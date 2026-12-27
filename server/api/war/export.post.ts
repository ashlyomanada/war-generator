import { createError, defineEventHandler, readBody, setHeader } from 'h3'
import type { WarExportRequest } from '../../../shared/types/war'
import { generateWarWorkbook, WarExportError } from '../../utils/warExporter'

export default defineEventHandler(async (event) => {
  const body = await readBody<Partial<WarExportRequest>>(event)

  const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : ''
  const position = typeof body?.position === 'string' ? body.position.trim() : ''
  const periodCovered = typeof body?.periodCovered === 'string' ? body.periodCovered.trim() : ''
  const customFilename = typeof body?.customFilename === 'string' ? body.customFilename.trim() : undefined
  const month = Number(body?.month)
  const year = Number(body?.year)
  const weekNumber = Number(body?.weekNumber)
  const entries = Array.isArray(body?.entries) ? body.entries : null

  if (!fullName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Full name is required to export the WAR.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (!position) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Position is required to export the WAR.',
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

  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 53) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid week number.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  if (!entries || entries.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'At least one entry row is required.',
      data: { code: 'INVALID_INPUT' }
    })
  }

  const sanitizedEntries = entries.map((entry) => {
    const rawDuration = entry.duration as unknown
    const parsedDuration =
      rawDuration === null || rawDuration === undefined || rawDuration === ''
        ? null
        : Number(rawDuration)

    if (parsedDuration !== null && (!Number.isFinite(parsedDuration) || parsedDuration < 0)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Duration must be a non-negative number or blank.',
        data: { code: 'INVALID_INPUT' }
      })
    }

    return {
      date: typeof entry.date === 'string' ? entry.date.trim() : '',
      description: typeof entry.description === 'string' ? entry.description : '',
      startTime: typeof entry.startTime === 'string' ? entry.startTime.trim() : '',
      endTime: typeof entry.endTime === 'string' ? entry.endTime.trim() : '',
      duration: parsedDuration,
      remarks: typeof entry.remarks === 'string' ? entry.remarks : ''
    }
  })

  try {
    const { buffer, filename } = await generateWarWorkbook({
      fullName,
      position,
      month,
      year,
      weekNumber,
      periodCovered,
      customFilename,
      entries: sanitizedEntries
    })

    const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_')
    setHeader(
      event,
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
    setHeader(
      event,
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
    )
    setHeader(event, 'X-War-Filename', filename)

    return buffer
  } catch (err) {
    if (err instanceof WarExportError) {
      throw createError({
        statusCode: err.statusCode,
        statusMessage: err.message,
        data: { code: err.code }
      })
    }
    const message = err instanceof Error ? err.message : 'Failed to generate WAR workbook.'
    throw createError({
      statusCode: 500,
      statusMessage: message,
      data: { code: 'EXPORT_FAILED' }
    })
  }
})
