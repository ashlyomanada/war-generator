import { describe, expect, it } from 'vitest'
import { calculateWorkingHours, parseTimeToMinutes } from '../shared/utils/time'

describe('time utilities', () => {
  it('parses valid HH:mm and HH:mm:ss strings', () => {
    expect(parseTimeToMinutes('08:00')).toBe(480)
    expect(parseTimeToMinutes('17:00:00')).toBe(1020)
    expect(parseTimeToMinutes('25:00')).toBeNull()
    expect(parseTimeToMinutes('')).toBeNull()
    expect(parseTimeToMinutes('abc')).toBeNull()
  })

  it('calculates working hours deducting 1h lunch for shifts >= 6h', () => {
    expect(calculateWorkingHours('08:00', '17:00')).toBe(8)
    expect(calculateWorkingHours('09:00', '18:00')).toBe(8)
    expect(calculateWorkingHours('08:00', '12:00')).toBe(4)
    expect(calculateWorkingHours('13:00', '17:30')).toBe(4.5)
    expect(calculateWorkingHours('08:00', '14:00')).toBe(5)
    expect(calculateWorkingHours('17:00', '08:00')).toBeNull()
    expect(calculateWorkingHours('', '17:00')).toBeNull()
  })
})
