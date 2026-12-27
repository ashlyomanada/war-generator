import { describe, expect, it } from 'vitest'
import { parseTabDate } from '../server/utils/tabDateParser'

describe('parseTabDate', () => {
  it('parses standard ISO tab names', () => {
    expect(parseTabDate('2026-04-01')).toBe('2026-04-01')
    expect(parseTabDate('2025-08-11')).toBe('2025-08-11')
  })

  it('tolerates extra whitespace and non-breaking spaces', () => {
    expect(parseTabDate('  2026-04-01  ')).toBe('2026-04-01')
    expect(parseTabDate('\u00a02026 - 04 - 01\u00a0')).toBe('2026-04-01')
  })

  it('tolerates unpadded month/day and stray leading zero in day/month', () => {
    expect(parseTabDate('2026-04-1')).toBe('2026-04-01')
    expect(parseTabDate('2026-4-1')).toBe('2026-04-01')
    expect(parseTabDate('2026-09-010')).toBe('2026-09-10')
    expect(parseTabDate('2026-009-010')).toBe('2026-09-10')
    expect(parseTabDate('2026/4/1')).toBe('2026-04-01')
  })

  it('rejects impossible calendar dates and non-date tab names', () => {
    expect(parseTabDate('2026-02-30')).toBeNull()
    expect(parseTabDate('2026-13-01')).toBeNull()
    expect(parseTabDate('2026-09-00')).toBeNull()
    expect(parseTabDate('2026-04-31')).toBeNull()
    expect(parseTabDate('Summary')).toBeNull()
    expect(parseTabDate('Template')).toBeNull()
    expect(parseTabDate('2026-04-01 copy')).toBeNull()
    expect(parseTabDate('')).toBeNull()
  })
})
