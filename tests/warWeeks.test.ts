import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { extractAvailableWeeksForUser } from '../server/utils/warParser'

describe('extractAvailableWeeksForUser', () => {
  it('lists weeks newest-first and defaults to latest week with actual entries', async () => {
    const wb = new ExcelJS.Workbook()

    // Dec 2026 Week 1 (Dec 7-11): has entries for Ashly
    const dec7 = wb.addWorksheet('2026-12-07')
    dec7.addRow(['Name', 'Last', 'Today'])
    dec7.addRow(['Ashly', '', 'Monday work'])
    dec7.addRow(['Other', '', 'OTHER_SECRET'])

    const dec9 = wb.addWorksheet('2026-12-09')
    dec9.addRow(['Name', 'Last', 'Today'])
    dec9.addRow(['Ashly', 'Finished Monday', 'Wednesday work'])

    // Dec 2026 Week 2 (Dec 14-18): has entries for Ashly
    const dec14 = wb.addWorksheet('2026-12-14')
    dec14.addRow(['Name', 'Last', 'Today'])
    dec14.addRow(['Ashly', 'Finished Wednesday', 'Week 2 task'])

    // Dec 2026 Week 3 (Dec 21-25): matched row exists, but completely empty!
    const dec21 = wb.addWorksheet('2026-12-21')
    dec21.addRow(['Name', 'Last', 'Today'])
    dec21.addRow(['Ashly', '', ''])

    const buf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer)
    const res = await extractAvailableWeeksForUser({
      buffer: buf,
      sheetName: 'Ashly',
      spreadsheetId: 'test',
      sourceType: 'uploaded_xlsx'
    })

    // Privacy check
    expect(JSON.stringify(res)).not.toContain('OTHER_SECRET')

    // Sorted newest first
    expect(res.weeks.map((w) => w.monday)).toEqual(['2026-12-21', '2026-12-14', '2026-12-07'])
    // Week 3 is empty -> latestWeekWithEntries must be Week 2 (2026-12-14)
    expect(res.latestWeekWithEntries?.monday).toBe('2026-12-14')
    expect(res.latestWeekWithEntries?.weekNumber).toBe(2)
    expect(res.latestWeekWithEntries?.entryCount).toBe(1)
    expect(res.weeks[0]?.hasEntries).toBe(false)
    expect(res.weeks[2]?.entryCount).toBe(2)
  })
})
