import { describe, expect, it } from 'vitest'
import {
  buildWarFilename,
  formatPeriodCovered,
  getWeekAssignmentForDate,
  getWeeksForMonth,
  resolveWarFilename
} from '../shared/utils/week'

describe('week rule', () => {
  it('assigns Week 1 to the week containing the first Monday (Dec 2026)', () => {
    // Dec 1, 2026 is Tuesday -> first Monday is Dec 7, 2026
    const weeks = getWeeksForMonth(2026, 12)
    expect(weeks).toHaveLength(4)
    expect(weeks[0]?.monday).toBe('2026-12-07')
    expect(weeks[0]?.friday).toBe('2026-12-11')
    expect(weeks[3]?.monday).toBe('2026-12-28')
    expect(weeks[3]?.friday).toBe('2027-01-01')
    expect(weeks[3]?.periodCovered).toBe('December 28, 2026 – January 1, 2027')
  })

  it('handles months starting on Monday with 5 weeks (Jun 2026)', () => {
    const weeks = getWeeksForMonth(2026, 6)
    expect(weeks).toHaveLength(5)
    expect(weeks[0]?.monday).toBe('2026-06-01')
    expect(weeks[4]?.monday).toBe('2026-06-29')
    expect(weeks[4]?.friday).toBe('2026-07-03')
    expect(weeks[4]?.periodCovered).toBe('June 29 – July 3, 2026')
  })

  it('matches the template sample week (Aug 11–15, 2025 is Week 2)', () => {
    // Aug 1, 2025 is Friday -> first Monday is Aug 4 (Week 1), second Monday is Aug 11 (Week 2)
    const weeks = getWeeksForMonth(2025, 8)
    expect(weeks[1]?.monday).toBe('2025-08-11')
    expect(weeks[1]?.friday).toBe('2025-08-15')
    expect(weeks[1]?.periodCovered).toBe('August 11–15, 2025')
  })

  it('assigns cross-month dates to Monday’s month', () => {
    // Wednesday July 1, 2026 belongs to Monday June 29, 2026 (June Week 5)
    expect(getWeekAssignmentForDate('2026-07-01')).toEqual({
      year: 2026,
      month: 6,
      weekNumber: 5,
      monday: '2026-06-29'
    })
    // Sunday Dec 6, 2026 belongs to Monday Nov 30, 2026 (Nov Week 5)
    expect(getWeekAssignmentForDate('2026-12-06')).toEqual({
      year: 2026,
      month: 11,
      weekNumber: 5,
      monday: '2026-11-30'
    })
  })

  it('formats same-month, cross-month, and cross-year periods', () => {
    expect(formatPeriodCovered('2026-12-07', '2026-12-11')).toBe('December 7–11, 2026')
    expect(formatPeriodCovered('2026-06-29', '2026-07-03')).toBe('June 29 – July 3, 2026')
    expect(formatPeriodCovered('2026-12-28', '2027-01-01')).toBe('December 28, 2026 – January 1, 2027')
  })
})

describe('buildWarFilename', () => {
  it('matches the expected filename convention', () => {
    expect(buildWarFilename('Ashly Omanada', 12, 2026, 1)).toBe(
      'WAR_Ashly_Omanada_December_2026_WEEK_1.xlsx'
    )
  })

  it('sanitizes extra spaces and invalid filename characters', () => {
    expect(buildWarFilename('  Ashly  /  Omanada: Jr  ', 4, 2026, 3)).toBe(
      'WAR_Ashly_Omanada_Jr_April_2026_WEEK_3.xlsx'
    )
  })

  it('resolves optional custom filenames safely and keeps .xlsx extension', () => {
    expect(resolveWarFilename('', 'WAR_Default.xlsx')).toBe('WAR_Default.xlsx')
    expect(resolveWarFilename('My Custom WAR 2026', 'WAR_Default.xlsx')).toBe(
      'My_Custom_WAR_2026.xlsx'
    )
    expect(resolveWarFilename('Ashly/Report:Final.xlsx', 'WAR_Default.xlsx')).toBe(
      'AshlyReportFinal.xlsx'
    )
    expect(resolveWarFilename('   ///   ', 'WAR_Default.xlsx')).toBe('WAR_Default.xlsx')
  })
})
