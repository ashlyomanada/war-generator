import { describe, expect, it } from 'vitest'
import { buildExportUrl, extractSpreadsheetId } from '../server/utils/googleSheets'

describe('Google Sheets URL validation', () => {
  it('extracts spreadsheet ID from standard Google Sheets links', () => {
    const id = extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1lIs1SBcIfa-aWG6Xv7StQivcDjsMCSSt9ZZkjBAYFXs/edit?gid=1663964919#gid=1663964919'
    )
    expect(id).toBe('1lIs1SBcIfa-aWG6Xv7StQivcDjsMCSSt9ZZkjBAYFXs')
    expect(buildExportUrl(id)).toBe(
      'https://docs.google.com/spreadsheets/d/1lIs1SBcIfa-aWG6Xv7StQivcDjsMCSSt9ZZkjBAYFXs/export?format=xlsx'
    )
  })

  it('rejects non-Google hosts, http, and malformed links', () => {
    expect(() => extractSpreadsheetId('https://example.com/spreadsheets/d/1234567890abcdef/edit')).toThrow()
    expect(() => extractSpreadsheetId('https://docs.google.com.evil.com/spreadsheets/d/1234567890abcdef/edit')).toThrow()
    expect(() => extractSpreadsheetId('http://docs.google.com/spreadsheets/d/1234567890abcdef/edit')).toThrow()
    expect(() => extractSpreadsheetId('https://docs.google.com/document/d/1234567890abcdef/edit')).toThrow()
    expect(() => extractSpreadsheetId('not a url')).toThrow()
    expect(() => extractSpreadsheetId('')).toThrow()
  })
})
