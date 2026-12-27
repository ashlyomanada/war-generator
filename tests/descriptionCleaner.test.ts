import { describe, expect, it } from 'vitest'
import { cleanActivityDescription } from '../shared/utils/descriptionCleaner'

describe('cleanActivityDescription', () => {
  it('converts numbered/dashed items to tidy bullets, trims trailing commas, and keeps headers', () => {
    const raw = [
      'NAAWAN:   ',
      '',
      '1. Read only Role issue. - For Deployment',
      '2. No instructor reflected in the student user portal. - For Deployment',
      '1. Read only Role issue. - For Deployment',
      '',
      'EVSU',
      '- evsu logo only = remove iso in TOR,  ',
      '- TOR - Remove reference number and printed by, ',
      '- evsu logo only = remove iso in TOR'
    ].join('\n')

    expect(cleanActivityDescription(raw)).toBe(
      [
        'NAAWAN:',
        '• Read only Role issue. - For Deployment',
        '• No instructor reflected in the student user portal. - For Deployment',
        '',
        'EVSU:',
        '• evsu logo only = remove iso in TOR',
        '• TOR - Remove reference number and printed by'
      ].join('\n')
    )
  })

  it('preserves blank strings and single short leave codes', () => {
    expect(cleanActivityDescription('')).toBe('')
    expect(cleanActivityDescription('   \n  ')).toBe('')
    expect(cleanActivityDescription('SL')).toBe('SL')
  })

  it('turns multi-line plain sentences into bullet lines without adding or rewording tasks', () => {
    const raw = [
      'Fixed login redirect bug.',
      'Updated user profile validation.',
      'Fixed login redirect bug'
    ].join('\n')

    expect(cleanActivityDescription(raw)).toBe(
      ['• Fixed login redirect bug.', '• Updated user profile validation.'].join('\n')
    )
  })
})
