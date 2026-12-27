import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { parseWarWorkbook } from '../server/utils/warParser'

async function buildSampleWorkbookBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()

  const addTab = (name: string, rows: Array<[string, string | ExcelJS.CellRichTextValue, string]>) => {
    const ws = wb.addWorksheet(name)
    ws.addRow(['Name', 'Last Activities', "Today's Activities"])
    for (const row of rows) {
      ws.addRow(row)
    }
  }

  // Non-date tab should appear in unparsedTabs
  addTab('Summary', [['Ashly', 'SECRET SUMMARY', 'SECRET']])

  // Week 1 of April 2026: Mon 2026-04-06 .. Fri 2026-04-10
  // Use messy tab names (" 2026-04-6 ", "2026-04-007")
  addTab(' 2026-04-6 ', [
    ['OtherPerson', 'OTHER_LAST_SHOULD_NEVER_APPEAR', 'OTHER_TODAY_SHOULD_NEVER_APPEAR'],
    ['Ashly', 'Previous week work', 'Planned Monday API work']
  ])
  addTab('2026-04-007', [
    ['Ashly', 'Completed Monday API work', 'Planned Tuesday UI work'],
    ['OtherPerson', 'OTHER_SECRET_2', 'OTHER_SECRET_3']
  ])
  // Wednesday tab missing completely -> Tuesday falls back to Today's Activities (Wait: Thursday is next working day within 7 days -> uses Thursday's Last Activities)
  addTab('2026-04-09', [
    ['Ashly', 'Completed Tuesday UI work', 'Planned Thursday bugfix']
  ])
  // Friday 2026-04-10 has Today's Activities; no next Monday tab yet -> falls back to Today's Activities + review flag
  addTab('2026-04-10', [
    ['Ashly', '', { richText: [{ text: 'Planned Friday ' }, { text: 'deployment' }] }]
  ])

  const arr = await wb.xlsx.writeBuffer()
  return Buffer.from(arr as ArrayBuffer)
}

describe('parseWarWorkbook', () => {
  it('applies next-day Last Activities rule, review fallback, missing flag, and privacy', async () => {
    const buffer = await buildSampleWorkbookBuffer()

    const result = await parseWarWorkbook({
      buffer,
      sheetName: 'ashly', // case-insensitive
      month: 4,
      year: 2026,
      weekNumber: 1,
      weekOverride: 9,
      spreadsheetId: 'test-id',
      sourceType: 'uploaded_xlsx'
    })

    expect(result.unparsedTabs).toEqual(['Summary'])
    expect(result.effectiveWeekNumber).toBe(9)
    expect(result.matchedRowFound).toBe(true)

    // Privacy check: other people's data must not appear anywhere in serialized response
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('OtherPerson')
    expect(serialized).not.toContain('OTHER_LAST_SHOULD_NEVER_APPEAR')
    expect(serialized).not.toContain('OTHER_SECRET')

    const [mon, tue, wed, thu, fri] = result.entries

    // Monday pulls Last Activities from Tuesday tab ("2026-04-007")
    expect(mon?.description).toBe('• Completed Monday API work')
    expect(mon?.source).toBe('next_day_last')
    expect(mon?.needsReview).toBe(false)
    expect(mon?.duration).toBe(8)

    // Tuesday pulls Last Activities from next working day tab ("2026-04-09")
    expect(tue?.description).toBe('• Completed Tuesday UI work')
    expect(tue?.source).toBe('next_day_last')
    expect(tue?.needsReview).toBe(false)

    // Wednesday tab is missing completely -> left blank & flagged (never duplicate Thursday's Last Activities)
    expect(wed?.isMissing).toBe(true)
    expect(wed?.description).toBe('')
    expect(wed?.duration).toBeNull()
    expect(wed?.needsReview).toBe(true)
    expect(result.totalHours).toBe(32)

    // Thursday: next working day (Friday) has empty Last Activities -> falls back to Thursday's Today's Activities + review
    expect(thu?.description).toBe('• Planned Thursday bugfix')
    expect(thu?.source).toBe('same_day_today')
    expect(thu?.needsReview).toBe(true)

    // Friday: no next working day tab yet -> falls back to richText Today's Activities + review
    expect(fri?.description).toBe('• Planned Friday deployment')
    expect(fri?.source).toBe('same_day_today')
    expect(fri?.needsReview).toBe(true)
  })

  it('leaves completely missing days blank and excludes them from totalHours', async () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('2026-04-06')
    ws.addRow(['Name', 'Last', 'Today'])
    ws.addRow(['Ashly', '', 'Only Monday logged'])
    const buffer = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer)

    const result = await parseWarWorkbook({
      buffer,
      sheetName: 'Ashly',
      month: 4,
      year: 2026,
      weekNumber: 1,
      spreadsheetId: null,
      sourceType: 'uploaded_xlsx'
    })

    expect(result.entries[0]?.description).toBe('• Only Monday logged')
    expect(result.entries[0]?.needsReview).toBe(true)
    expect(result.entries[1]?.isMissing).toBe(true)
    expect(result.entries[1]?.description).toBe('')
    expect(result.entries[1]?.duration).toBeNull()
    expect(result.totalHours).toBe(8)
  })
})
