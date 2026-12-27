import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { extractUniqueNamesFromWorkbook } from '../server/utils/warParser'

describe('extractUniqueNamesFromWorkbook', () => {
  it('collects unique cleaned names from Column A across date tabs only, filtering headers/junk', async () => {
    const wb = new ExcelJS.Workbook()

    const t1 = wb.addWorksheet('2026-12-07')
    t1.addRow(['DEV/QA', 'Last Activities', "Today's Activities"])
    t1.addRow(['Ashly', 'SECRET_TASK_1', 'SECRET_TASK_2'])
    t1.addRow(['Sage', 'OTHER_TASK', 'OTHER_TASK'])
    t1.addRow(['Name', '', ''])
    t1.addRow(['0', '', ''])

    const t2 = wb.addWorksheet('2026-12-09')
    t2.addRow(['Name', 'Last Activities', "Today's Activities"])
    t2.addRow(['ashly', 'SECRET_TASK_3', ''])
    t2.addRow(['Ashly', 'SECRET_TASK_4', ''])
    t2.addRow(['Column 1', '', ''])
    t2.addRow(['Ticket Counts: ' + 'x'.repeat(80), '', ''])
    t2.addRow(['Richard', 'OTHER_2', ''])

    const nonDate = wb.addWorksheet('Summary')
    nonDate.addRow(['Header', 'Last', 'Today'])
    nonDate.addRow(['ShouldNotAppear', 'SECRET', 'SECRET'])

    const buf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer)
    const res = await extractUniqueNamesFromWorkbook({
      buffer: buf,
      spreadsheetId: 'test',
      sourceType: 'uploaded_xlsx'
    })

    expect(res.names).toEqual(['Ashly', 'Richard', 'Sage'])
    expect(res.totalParsedDateTabs).toBe(2)
    expect(res.unparsedTabs).toEqual(['Summary'])

    // Privacy check: no task text leaked
    const serialized = JSON.stringify(res)
    expect(serialized).not.toContain('SECRET')
    expect(serialized).not.toContain('OTHER')
  })
})
