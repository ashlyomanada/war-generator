import ExcelJS from 'exceljs'
import { access } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { WarExportRequest } from '../../shared/types/war'
import { buildWarFilename, resolveWarFilename } from '../../shared/utils/week'

const TEMPLATE_SHEET_NAME = 'WAR'
const FIRST_ENTRY_ROW = 6
const LAST_SUM_ROW = 53
const LAST_CLEAR_ROW = 63
const TOTAL_CELL_REF = 'E64'

export interface ExportWarResult {
  buffer: Buffer
  filename: string
  totalHours: number
}

export class WarExportError extends Error {
  constructor(
    public readonly code: 'TEMPLATE_MISSING' | 'EXPORT_FAILED',
    message: string,
    public readonly statusCode: number = 500
  ) {
    super(message)
    this.name = 'WarExportError'
  }
}

export function getDefaultTemplatePath(): string {
  return resolve(process.cwd(), 'templates', 'war-template.xlsx')
}

/**
 * Converts "HH:mm" or "HH:mm:ss" into an Excel time fraction [0, 1).
 * Returns null if blank or invalid.
 */
export function parseTimeToExcelFraction(timeStr: string): number | null {
  const trimmed = timeStr.trim()
  if (!trimmed) return null

  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed)
  if (!match) return null

  const hours = Number.parseInt(match[1]!, 10)
  const minutes = Number.parseInt(match[2]!, 10)
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return null
  }

  return (hours * 3600 + minutes * 60 + seconds) / 86400
}

/**
 * Converts "YYYY-MM-DD" to a UTC midnight Date so Excel stores the exact calendar date
 * with no local timezone shifting.
 */
export function parseIsoDateForExcel(iso: string): Date | string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return iso
  const year = Number.parseInt(match[1]!, 10)
  const month = Number.parseInt(match[2]!, 10)
  const day = Number.parseInt(match[3]!, 10)
  const d = new Date(Date.UTC(year, month - 1, day))
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return iso
  }
  return d
}

function estimateRowHeight(description: string, existingHeight?: number): number {
  const minHeight = existingHeight && existingHeight > 18 ? existingHeight : 22
  if (!description) return minHeight

  const charsPerLine = 56
  const lines = description
    .split('\n')
    .reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / charsPerLine)), 0)

  return Math.max(minHeight, lines * 15 + 8)
}

export async function generateWarWorkbook(
  payload: WarExportRequest,
  templatePath: string = getDefaultTemplatePath()
): Promise<ExportWarResult> {
  try {
    await access(templatePath)
  } catch {
    throw new WarExportError(
      'TEMPLATE_MISSING',
      `Template file not found at ${templatePath}. Place your template workbook at templates/war-template.xlsx.`,
      500
    )
  }

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(templatePath)

  const ws = workbook.getWorksheet(TEMPLATE_SHEET_NAME)
  if (!ws) {
    throw new WarExportError(
      'TEMPLATE_MISSING',
      `Worksheet "${TEMPLATE_SHEET_NAME}" was not found in templates/war-template.xlsx.`,
      500
    )
  }

  const maxEntries = LAST_SUM_ROW - FIRST_ENTRY_ROW + 1
  if (payload.entries.length > maxEntries) {
    throw new WarExportError(
      'EXPORT_FAILED',
      `Too many rows (${payload.entries.length}). The WAR template supports up to ${maxEntries} entries (rows ${FIRST_ENTRY_ROW}–${LAST_SUM_ROW}).`,
      400
    )
  }

  // Clear old entry values in rows 6–63 while preserving formatting, borders, widths, and merges
  for (let r = FIRST_ENTRY_ROW; r <= LAST_CLEAR_ROW; r++) {
    const row = ws.getRow(r)
    for (let c = 1; c <= 6; c++) {
      row.getCell(c).value = null
    }
  }

  // Fill metadata headers (B1:E1, B2:E2, B3:E3 are merged in the template)
  ws.getCell('B1').value = payload.fullName.trim()
  ws.getCell('B2').value = payload.position.trim()
  ws.getCell('B3').value = payload.periodCovered.trim()

  // Preserve base style from template row 6 for any rows added past the sample rows
  const sampleDateFmt = ws.getCell(`A${FIRST_ENTRY_ROW}`).numFmt || 'm/d/yyyy'
  const sampleStartFmt = ws.getCell(`C${FIRST_ENTRY_ROW}`).numFmt || 'h:mm:ss'
  const sampleEndFmt = ws.getCell(`D${FIRST_ENTRY_ROW}`).numFmt || 'h:mm:ss'

  let totalHours = 0

  payload.entries.forEach((entry, index) => {
    const rowNumber = FIRST_ENTRY_ROW + index
    const row = ws.getRow(rowNumber)

    const dateCell = row.getCell(1)
    dateCell.value = entry.date ? parseIsoDateForExcel(entry.date) : null
    if (!dateCell.numFmt) dateCell.numFmt = sampleDateFmt

    const descCell = row.getCell(2)
    const description = entry.description ?? ''
    descCell.value = description ? description : null
    descCell.alignment = {
      ...(descCell.alignment ?? {}),
      vertical: 'middle',
      horizontal: descCell.alignment?.horizontal ?? 'left',
      wrapText: true
    }

    const startCell = row.getCell(3)
    const startFraction = parseTimeToExcelFraction(entry.startTime ?? '')
    startCell.value = startFraction
    startCell.numFmt = sampleStartFmt

    const endCell = row.getCell(4)
    const endFraction = parseTimeToExcelFraction(entry.endTime ?? '')
    endCell.value = endFraction
    endCell.numFmt = sampleEndFmt

    const durationCell = row.getCell(5)
    const hasNumericDuration =
      typeof entry.duration === 'number' && Number.isFinite(entry.duration)
    if (hasNumericDuration) {
      durationCell.value = entry.duration
      totalHours += entry.duration!
    } else {
      durationCell.value = null
    }
    // Always store numeric duration formatted as 0"hrs" so E64's SUM adds up properly
    durationCell.numFmt = '0"hrs"'

    const remarksCell = row.getCell(6)
    remarksCell.value = entry.remarks?.trim() ? entry.remarks.trim() : null

    row.height = estimateRowHeight(description, row.height)
  })

  // Ensure E64 keeps =SUM(E6:E53) with cached numeric result for non-recalculating viewers
  const totalCell = ws.getCell(TOTAL_CELL_REF)
  totalCell.value = { formula: 'SUM(E6:E53)', result: totalHours }

  const rawBuffer = await workbook.xlsx.writeBuffer()
  const buffer = Buffer.from(rawBuffer as ArrayBuffer)

  const defaultFilename = buildWarFilename(
    payload.fullName,
    payload.month,
    payload.year,
    payload.weekNumber
  )
  const filename = resolveWarFilename(payload.customFilename, defaultFilename)

  return { buffer, filename, totalHours }
}
