import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { generateWarWorkbook } from '../server/utils/warExporter'

describe('generateWarWorkbook', () => {
  it('fills template preserving merges, clearing old entries, storing numeric 8 as 0"hrs", and summing in E64', async () => {
    const result = await generateWarWorkbook({
      fullName: 'Ashly Omanada',
      position: 'Junior Developer',
      month: 12,
      year: 2026,
      weekNumber: 1,
      periodCovered: 'December 7–11, 2026',
      entries: [
        {
          date: '2026-12-07',
          description: 'Built WAR parser module',
          startTime: '08:00',
          endTime: '17:00',
          duration: 8,
          remarks: ''
        },
        {
          date: '2026-12-08',
          description: 'Added ExcelJS template export',
          startTime: '08:00',
          endTime: '17:00',
          duration: 8,
          remarks: 'Verified'
        },
        {
          date: '2026-12-09',
          description: '',
          startTime: '',
          endTime: '',
          duration: null,
          remarks: ''
        },
        {
          date: '2026-12-10',
          description: 'Wrote unit tests',
          startTime: '08:00',
          endTime: '17:00',
          duration: 8,
          remarks: ''
        },
        {
          date: '2026-12-11',
          description: 'Final QA & walkthrough',
          startTime: '08:00',
          endTime: '17:00',
          duration: 8,
          remarks: ''
        }
      ]
    })

    expect(result.filename).toBe('WAR_Ashly_Omanada_December_2026_WEEK_1.xlsx')
    expect(result.totalHours).toBe(32)

    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(result.buffer)
    const ws = wb.getWorksheet('WAR')
    expect(ws).toBeDefined()

    // Metadata
    expect(ws!.getCell('B1').value).toBe('Ashly Omanada')
    expect(ws!.getCell('B2').value).toBe('Junior Developer')
    expect(ws!.getCell('B3').value).toBe('December 7–11, 2026')

    // Merges preserved
    expect(ws!.model.merges).toEqual(expect.arrayContaining(['B1:E1', 'B2:E2', 'B3:E3', 'A4:F4']))

    // Numeric duration formatted as 0"hrs"
    expect(ws!.getCell('E6').value).toBe(8)
    expect(ws!.getCell('E6').numFmt).toBe('0"hrs"')
    expect(ws!.getCell('E8').value).toBeNull()

    // Formula in E64 intact with cached sum
    const e64 = ws!.getCell('E64').value as { formula: string; result: number }
    expect(e64.formula).toBe('SUM(E6:E53)')
    expect(e64.result).toBe(32)

    // Old rows beyond entry count are blank
    expect(ws!.getCell('B11').value).toBeNull()
    expect(ws!.getCell('E11').value).toBeNull()
  })

  it('excludes holiday/leave blank durations and accurately sums fractional hours in E64', async () => {
    const result = await generateWarWorkbook({
      fullName: 'Ashly Omanada',
      position: 'Junior Developer',
      month: 12,
      year: 2026,
      weekNumber: 2,
      periodCovered: 'December 14–18, 2026',
      entries: [
        { date: '2026-12-14', description: '• Half day work', startTime: '08:00', endTime: '12:30', duration: 4.5, remarks: '' },
        { date: '2026-12-15', description: '', startTime: '', endTime: '', duration: null, remarks: 'Holiday' },
        { date: '2026-12-16', description: '', startTime: '', endTime: '', duration: null, remarks: 'Leave' },
        { date: '2026-12-17', description: '• Full day', startTime: '08:00', endTime: '17:00', duration: 8, remarks: '' }
      ]
    })

    expect(result.totalHours).toBe(12.5)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(Uint8Array.from(result.buffer).buffer)
    const ws = wb.getWorksheet('WAR')!
    expect(ws.getCell('E6').value).toBe(4.5)
    expect(ws.getCell('E7').value).toBeNull()
    expect(ws.getCell('F7').value).toBe('Holiday')
    expect(ws.getCell('F8').value).toBe('Leave')
    const e64 = ws.getCell('E64').value as { formula: string; result: number }
    expect(e64.formula).toBe('SUM(E6:E53)')
    expect(e64.result).toBe(12.5)
  })

  it('uses sanitized customFilename when provided and defaults otherwise', async () => {
    const custom = await generateWarWorkbook({
      fullName: 'Ashly Omanada',
      position: 'Junior Developer',
      month: 12,
      year: 2026,
      weekNumber: 1,
      periodCovered: 'December 7–11, 2026',
      customFilename: 'Ashly_Dec_W1_Renamed',
      entries: [
        { date: '2026-12-07', description: '• API work', startTime: '08:00', endTime: '17:00', duration: 8, remarks: '' }
      ]
    })
    expect(custom.filename).toBe('Ashly_Dec_W1_Renamed.xlsx')
    expect(custom.totalHours).toBe(8)
  })
})
