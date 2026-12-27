export interface SavedWarPreferences {
  sheetUrl: string
  sheetName: string
  fullName: string
  position: string
  month: number
  year: number
  setupCompleted: boolean
}

const STORAGE_KEY = 'war-generator:preferences:v1'

export function useWarPreferences() {
  const now = new Date()

  const defaults: SavedWarPreferences = {
    sheetUrl: '',
    sheetName: '',
    fullName: '',
    position: '',
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    setupCompleted: false
  }

  function loadPreferences(): SavedWarPreferences {
    if (!import.meta.client) return { ...defaults }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return { ...defaults }
      const parsed = JSON.parse(raw) as Partial<SavedWarPreferences>
      const sheetName = typeof parsed.sheetName === 'string' ? parsed.sheetName : defaults.sheetName
      const fullName = typeof parsed.fullName === 'string' ? parsed.fullName : defaults.fullName
      const position = typeof parsed.position === 'string' ? parsed.position : defaults.position
      const sheetUrl = typeof parsed.sheetUrl === 'string' ? parsed.sheetUrl : defaults.sheetUrl
      const inferredComplete = Boolean(sheetName.trim() && fullName.trim() && position.trim())

      return {
        sheetUrl,
        sheetName,
        fullName,
        position,
        month:
          typeof parsed.month === 'number' && parsed.month >= 1 && parsed.month <= 12
            ? Math.trunc(parsed.month)
            : defaults.month,
        year:
          typeof parsed.year === 'number' && parsed.year >= 1970 && parsed.year <= 2100
            ? Math.trunc(parsed.year)
            : defaults.year,
        setupCompleted:
          typeof parsed.setupCompleted === 'boolean' ? parsed.setupCompleted : inferredComplete
      }
    } catch {
      return { ...defaults }
    }
  }

  /**
   * Saves all inputs EXCEPT week number / week override.
   */
  function savePreferences(prefs: SavedWarPreferences): void {
    if (!import.meta.client) return
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sheetUrl: prefs.sheetUrl,
          sheetName: prefs.sheetName,
          fullName: prefs.fullName,
          position: prefs.position,
          month: prefs.month,
          year: prefs.year,
          setupCompleted: prefs.setupCompleted
        })
      )
    } catch {
      // Ignore storage quota errors
    }
  }

  return {
    defaults,
    loadPreferences,
    savePreferences
  }
}
