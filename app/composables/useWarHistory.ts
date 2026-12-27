import type { WarEntry } from '../../shared/types/war'

export interface WarHistoryRecord {
  id: string
  savedAt: string
  filename: string
  sourceType: 'google_sheet' | 'uploaded_xlsx'
  sheetUrl: string
  sheetName: string
  fullName: string
  position: string
  month: number
  year: number
  weekNumber: number
  periodCovered: string
  totalHours: number
  entries: WarEntry[]
}

const HISTORY_STORAGE_KEY = 'war-generator:history:v1'
const MAX_HISTORY_ITEMS = 25

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function useWarHistory() {
  function loadHistory(): WarHistoryRecord[] {
    if (!import.meta.client) return []
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.filter(
        (item): item is WarHistoryRecord =>
          item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.filename === 'string' &&
          Array.isArray(item.entries)
      )
    } catch {
      return []
    }
  }

  function saveHistory(records: WarHistoryRecord[]): void {
    if (!import.meta.client) return
    try {
      window.localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(records.slice(0, MAX_HISTORY_ITEMS))
      )
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  function addHistoryRecord(
    current: WarHistoryRecord[],
    input: Omit<WarHistoryRecord, 'id' | 'savedAt'>
  ): WarHistoryRecord[] {
    const record: WarHistoryRecord = {
      ...input,
      id: makeId(),
      savedAt: new Date().toISOString(),
      entries: input.entries.map((entry) => ({ ...entry }))
    }

    // Replace existing identical filename + period if user re-exported same report
    const next = [
      record,
      ...current.filter(
        (item) => !(item.filename === record.filename && item.periodCovered === record.periodCovered)
      )
    ].slice(0, MAX_HISTORY_ITEMS)

    saveHistory(next)
    return next
  }

  function removeHistoryRecord(current: WarHistoryRecord[], id: string): WarHistoryRecord[] {
    const next = current.filter((item) => item.id !== id)
    saveHistory(next)
    return next
  }

  function clearHistory(): WarHistoryRecord[] {
    saveHistory([])
    return []
  }

  return {
    loadHistory,
    addHistoryRecord,
    removeHistoryRecord,
    clearHistory
  }
}
