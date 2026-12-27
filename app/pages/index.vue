<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type {
  AvailableWeekSummary,
  WarApiErrorCode,
  WarEntry,
  WarNamesResponse,
  WarPreviewResponse,
  WarWeeksResponse
} from '../../shared/types/war'
import { cleanActivityDescription } from '../../shared/utils/descriptionCleaner'
import { buildWarFilename, getWeeksForMonth, resolveWarFilename } from '../../shared/utils/week'
import type { AppView } from '../components/CommandMenu.vue'
import type { WarHistoryRecord } from '../composables/useWarHistory'

const toast = useToast()
const colorMode = useColorMode()
const { defaults, loadPreferences, savePreferences } = useWarPreferences()
const { loadHistory, addHistoryRecord, removeHistoryRecord, clearHistory } = useWarHistory()

const sheetUrl = ref(defaults.sheetUrl)
const sheetName = ref(defaults.sheetName)
const fullName = ref(defaults.fullName)
const position = ref(defaults.position)
const month = ref(defaults.month)
const year = ref(defaults.year)
const setupCompleted = ref(defaults.setupCompleted)

// Week is intentionally NOT remembered across reloads
const weekNumber = ref(1)
const weekOverride = ref('')

// Optional custom filename (pre-filled with default value until user edits it)
const customFilename = ref('')
const filenameEditedByUser = ref(false)

const currentView = ref<AppView>('setup')
const commandMenuOpen = ref(false)

const availableNames = ref<string[]>([])
const loadingNames = ref(false)
const availableWeeks = ref<AvailableWeekSummary[]>([])
const loadingWeeks = ref(false)
const uploadedFile = ref<File | null>(null)
const uploadedFileName = ref('')

const loadingPreview = ref(false)
const exporting = ref(false)
const downloadingHistoryId = ref<string | null>(null)
const errorMessage = ref('')
const errorCode = ref<WarApiErrorCode | ''>('')

const preview = ref<WarPreviewResponse | null>(null)
const editableEntries = ref<WarEntry[]>([])
const editablePeriodCovered = ref('')
const undoStack = ref<Array<{ entries: WarEntry[]; periodCovered: string }>>([])
const historyRecords = ref<WarHistoryRecord[]>([])

// Slideover edit panel state
const editOpen = ref(false)
const editIndex = ref(-1)

// Last exported report info for success screen
const lastExport = ref<{ filename: string; periodCovered: string; totalHours: number } | null>(null)

const hydrated = ref(false)

const isDark = computed(() => colorMode.value === 'dark')

function toggleColorMode() {
  colorMode.preference = isDark.value ? 'light' : 'dark'
}

const effectiveWeekNumber = computed(() => {
  const parsed = Number(weekOverride.value)
  if (weekOverride.value.trim() !== '' && Number.isInteger(parsed) && parsed > 0) {
    return parsed
  }
  return preview.value?.weekNumber ?? weekNumber.value
})

const defaultFilename = computed(() => {
  try {
    return buildWarFilename(
      fullName.value,
      preview.value?.month ?? month.value,
      preview.value?.year ?? year.value,
      effectiveWeekNumber.value
    )
  } catch {
    return 'WAR.xlsx'
  }
})

// Keep customFilename synced to defaultFilename while user hasn't customized it
watch(defaultFilename, (nextDefault) => {
  if (!filenameEditedByUser.value) {
    customFilename.value = nextDefault
  }
}, { immediate: true })

function handleUpdateCustomFilename(value: string) {
  customFilename.value = value
  filenameEditedByUser.value = value.trim() !== '' && value !== defaultFilename.value
}

function handleResetFilename() {
  filenameEditedByUser.value = false
  customFilename.value = defaultFilename.value
}

const resolvedDownloadFilename = computed(() =>
  resolveWarFilename(
    filenameEditedByUser.value ? customFilename.value : '',
    defaultFilename.value
  )
)

const totalHours = computed(() =>
  Math.round(
    editableEntries.value.reduce(
      (sum, entry) =>
        sum + (typeof entry.duration === 'number' && Number.isFinite(entry.duration) ? entry.duration : 0),
      0
    ) * 100
  ) / 100
)

const editingEntry = computed(() =>
  editIndex.value >= 0 ? (editableEntries.value[editIndex.value] ?? null) : null
)

const showUploadHighlight = computed(
  () =>
    errorCode.value === 'ACCESS_DENIED' ||
    errorCode.value === 'NOT_XLSX' ||
    errorCode.value === 'SHEET_FETCH_FAILED'
)

const navItems = computed<Array<{ view: AppView; label: string; icon: string; disabled?: boolean }>>(() => [
  { view: 'dashboard', label: 'Dashboard', icon: 'i-lucide-home' },
  { view: 'week', label: 'Week', icon: 'i-lucide-calendar-days' },
  { view: 'preview', label: 'Preview', icon: 'i-lucide-grid-3x3', disabled: !preview.value },
  { view: 'history', label: 'History', icon: 'i-lucide-history' },
  { view: 'settings', label: 'Settings', icon: 'i-lucide-settings' }
])

onMounted(() => {
  const saved = loadPreferences()
  sheetUrl.value = saved.sheetUrl
  sheetName.value = saved.sheetName
  fullName.value = saved.fullName
  position.value = saved.position
  month.value = saved.month
  year.value = saved.year
  setupCompleted.value = saved.setupCompleted

  const weeks = getWeeksForMonth(year.value, month.value)
  weekNumber.value = weeks[0]?.weekNumber ?? 1
  historyRecords.value = loadHistory()

  if (!filenameEditedByUser.value) {
    customFilename.value = defaultFilename.value
  }

  currentView.value = saved.setupCompleted ? 'dashboard' : 'setup'
  hydrated.value = true

  // Quietly scan latest week for returning users with a saved Google Sheet URL
  if (saved.setupCompleted && saved.sheetUrl.trim() && saved.sheetName.trim()) {
    handleLoadWeeks(true)
  }
})

watch([sheetUrl, sheetName, fullName, position, month, year, setupCompleted], () => {
  if (!hydrated.value) return
  savePreferences({
    sheetUrl: sheetUrl.value,
    sheetName: sheetName.value,
    fullName: fullName.value,
    position: position.value,
    month: month.value,
    year: year.value,
    setupCompleted: setupCompleted.value
  })
})

// Keyboard shortcuts: Ctrl+K (command menu) and Ctrl+Enter (generate/download)
defineShortcuts({
  meta_k: () => {
    commandMenuOpen.value = !commandMenuOpen.value
  },
  meta_enter: () => {
    handleQuickGenerateShortcut()
  }
})

function handleQuickGenerateShortcut() {
  if (currentView.value === 'dashboard') {
    handleLoadPreview()
  } else if (currentView.value === 'week' || currentView.value === 'preview') {
    handleExport()
  }
}

function navigateTo(view: AppView) {
  errorMessage.value = ''
  errorCode.value = ''
  currentView.value = view

  // Automatically fetch the selected week when opening the Week tab without loaded data
  if (
    view === 'week' &&
    !preview.value &&
    !loadingPreview.value &&
    sheetName.value.trim() &&
    (sheetUrl.value.trim() || uploadedFile.value)
  ) {
    handleLoadPreview()
  }
}

function extractApiError(err: unknown): { message: string; code: WarApiErrorCode | '' } {
  if (err && typeof err === 'object') {
    const e = err as {
      data?: { statusMessage?: string; message?: string; data?: { code?: WarApiErrorCode } }
      statusMessage?: string
      message?: string
    }
    const code = e.data?.data?.code ?? ''
    const message =
      e.data?.statusMessage ||
      e.data?.message ||
      e.statusMessage ||
      e.message ||
      'Something went wrong. Please try again.'
    return { message, code }
  }
  return { message: 'Something went wrong. Please try again.', code: '' }
}

function notifyError(message: string, code: WarApiErrorCode | '' = '') {
  errorMessage.value = message
  errorCode.value = code
  toast.add({
    title: 'Action needed',
    description: message,
    color: 'error',
    icon: 'i-lucide-alert-circle'
  })
}

function pushUndoSnapshot() {
  if (!preview.value) return
  undoStack.value.push({
    entries: editableEntries.value.map((e) => ({ ...e })),
    periodCovered: editablePeriodCovered.value
  })
  if (undoStack.value.length > 30) {
    undoStack.value.shift()
  }
}

function handleUndo() {
  const prev = undoStack.value.pop()
  if (!prev) return
  editableEntries.value = prev.entries
  editablePeriodCovered.value = prev.periodCovered
  toast.add({ title: 'Undid last change', color: 'neutral', icon: 'i-lucide-undo-2' })
}

async function handleLoadNames() {
  errorMessage.value = ''
  errorCode.value = ''

  if (!sheetUrl.value.trim()) {
    notifyError('Paste a Google Sheets link first (starting with https://docs.google.com/spreadsheets/d/).', 'INVALID_SHEET_URL')
    return
  }

  loadingNames.value = true
  try {
    const data = await $fetch<WarNamesResponse>('/api/war/names', {
      method: 'POST',
      body: { sheetUrl: sheetUrl.value }
    })
    availableNames.value = data.names
    uploadedFile.value = null
    uploadedFileName.value = ''
    toast.add({
      title: `Found ${data.names.length} names`,
      description: `Scanned ${data.totalParsedDateTabs} date tabs from Column A.`,
      color: 'success',
      icon: 'i-lucide-users'
    })
  } catch (err) {
    const parsed = extractApiError(err)
    notifyError(parsed.message, parsed.code)
  } finally {
    loadingNames.value = false
  }
}

async function handleLoadWeeks(silent = false) {
  if (!sheetName.value.trim()) {
    if (!silent) notifyError('Pick your name in the sheet first so we can find your weeks.', 'INVALID_INPUT')
    return
  }

  loadingWeeks.value = true
  try {
    let data: WarWeeksResponse
    if (uploadedFile.value && !sheetUrl.value.trim()) {
      const formData = new FormData()
      formData.append('file', uploadedFile.value)
      formData.append('sheetName', sheetName.value)
      data = await $fetch<WarWeeksResponse>('/api/war/weeks-upload', {
        method: 'POST',
        body: formData
      })
    } else if (sheetUrl.value.trim()) {
      data = await $fetch<WarWeeksResponse>('/api/war/weeks', {
        method: 'POST',
        body: {
          sheetUrl: sheetUrl.value,
          sheetName: sheetName.value
        }
      })
    } else {
      return
    }

    availableWeeks.value = data.weeks
    if (data.latestWeekWithEntries) {
      year.value = data.latestWeekWithEntries.year
      month.value = data.latestWeekWithEntries.month
      weekNumber.value = data.latestWeekWithEntries.weekNumber
      if (!silent) {
        toast.add({
          title: `Latest week selected`,
          description: `${data.latestWeekWithEntries.periodCovered} (${data.latestWeekWithEntries.entryCount} entries)`,
          color: 'primary',
          icon: 'i-lucide-calendar-check'
        })
      }
    } else if (!silent) {
      toast.add({
        title: 'No entries found',
        description: `We didn't find any entries for "${sheetName.value}". Double-check your name in Settings.`,
        color: 'warning',
        icon: 'i-lucide-calendar-x'
      })
    }
  } catch (err) {
    if (!silent) {
      const parsed = extractApiError(err)
      notifyError(parsed.message, parsed.code)
    }
  } finally {
    loadingWeeks.value = false
  }
}

function handleSelectWeek(week: AvailableWeekSummary) {
  year.value = week.year
  month.value = week.month
  weekNumber.value = week.weekNumber
}

async function handleCompleteSetup() {
  setupCompleted.value = true
  currentView.value = 'dashboard'
  toast.add({
    title: 'All set!',
    description: 'Your details are saved in this browser.',
    color: 'success',
    icon: 'i-lucide-sparkles'
  })
  if (sheetUrl.value.trim() || uploadedFile.value) {
    await handleLoadWeeks(true)
  }
}

async function handleLoadPreview() {
  errorMessage.value = ''
  errorCode.value = ''

  if (!sheetName.value.trim()) {
    notifyError('Select your Column A name first (or open Settings).', 'INVALID_INPUT')
    return
  }

  if (uploadedFile.value && !sheetUrl.value.trim()) {
    await loadPreviewFromUploadedFile(uploadedFile.value)
    return
  }

  if (!sheetUrl.value.trim()) {
    notifyError('Add a Google Sheet link in Settings, or upload a downloaded .xlsx file.', 'INVALID_SHEET_URL')
    return
  }

  currentView.value = 'week'
  loadingPreview.value = true
  try {
    const data = await $fetch<WarPreviewResponse>('/api/war/preview', {
      method: 'POST',
      body: {
        sheetUrl: sheetUrl.value,
        sheetName: sheetName.value,
        month: month.value,
        year: year.value,
        weekNumber: weekNumber.value,
        weekOverride: weekOverride.value.trim() ? Number(weekOverride.value) : null
      }
    })
    applyPreview(data)
    toast.add({
      title: 'Week loaded',
      description: `${data.periodCovered} · ${data.totalHours.toFixed(2)} hrs`,
      color: 'success',
      icon: 'i-lucide-check-circle-2'
    })
  } catch (err) {
    const parsed = extractApiError(err)
    notifyError(parsed.message, parsed.code)
  } finally {
    loadingPreview.value = false
  }
}

async function loadPreviewFromUploadedFile(file: File) {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('sheetName', sheetName.value)
  formData.append('month', String(month.value))
  formData.append('year', String(year.value))
  formData.append('weekNumber', String(weekNumber.value))
  if (weekOverride.value.trim()) {
    formData.append('weekOverride', weekOverride.value.trim())
  }

  currentView.value = 'week'
  loadingPreview.value = true
  try {
    const data = await $fetch<WarPreviewResponse>('/api/war/preview-upload', {
      method: 'POST',
      body: formData
    })
    applyPreview(data)
    toast.add({
      title: 'Loaded from .xlsx',
      description: `${data.periodCovered} · ${data.totalHours.toFixed(2)} hrs`,
      color: 'success',
      icon: 'i-lucide-file-check'
    })
  } catch (err) {
    const parsed = extractApiError(err)
    notifyError(parsed.message, parsed.code)
  } finally {
    loadingPreview.value = false
  }
}

async function handleUploadFile(file: File) {
  errorMessage.value = ''
  errorCode.value = ''
  uploadedFile.value = file
  uploadedFileName.value = file.name

  loadingNames.value = true
  try {
    const namesForm = new FormData()
    namesForm.append('file', file)
    const namesData = await $fetch<WarNamesResponse>('/api/war/names-upload', {
      method: 'POST',
      body: namesForm
    })
    availableNames.value = namesData.names
    toast.add({
      title: `Loaded ${namesData.names.length} names from file`,
      description: file.name,
      color: 'success',
      icon: 'i-lucide-users'
    })
  } catch (err) {
    const parsed = extractApiError(err)
    notifyError(parsed.message, parsed.code)
    loadingNames.value = false
    return
  } finally {
    loadingNames.value = false
  }

  if (sheetName.value.trim() && currentView.value !== 'setup') {
    await handleLoadWeeks(true)
    await loadPreviewFromUploadedFile(file)
  }
}

function applyPreview(data: WarPreviewResponse) {
  preview.value = data
  editableEntries.value = data.entries.map((entry) => ({ ...entry }))
  editablePeriodCovered.value = data.periodCovered
  undoStack.value = []
  filenameEditedByUser.value = false
  customFilename.value = buildWarFilename(
    fullName.value,
    data.month,
    data.year,
    weekOverride.value.trim() && Number(weekOverride.value) > 0
      ? Number(weekOverride.value)
      : data.weekNumber
  )
}

function handleOpenEditDay(index: number) {
  editIndex.value = index
  editOpen.value = true
}

function handleUpdateDay(index: number, updated: WarEntry, shouldPushUndo: boolean) {
  if (shouldPushUndo) pushUndoSnapshot()
  editableEntries.value = editableEntries.value.map((item, i) => (i === index ? updated : item))
}

function handleAddDay() {
  pushUndoSnapshot()
  const nextIndex = editableEntries.value.length
  editableEntries.value = [
    ...editableEntries.value,
    {
      date: editableEntries.value[editableEntries.value.length - 1]?.date || '',
      description: '',
      startTime: '08:00',
      endTime: '17:00',
      duration: 8,
      remarks: '',
      source: 'missing',
      sourceTab: null,
      needsReview: false,
      isMissing: false,
      note: 'Added manually',
      dayType: 'work'
    }
  ]
  handleOpenEditDay(nextIndex)
}

function handleRemoveDay(index: number) {
  pushUndoSnapshot()
  editableEntries.value = editableEntries.value.filter((_, i) => i !== index)
  editOpen.value = false
  editIndex.value = -1
  toast.add({ title: 'Removed day row', color: 'neutral', icon: 'i-lucide-trash-2' })
}

function handleCleanAllBullets() {
  if (editableEntries.value.length === 0) return
  pushUndoSnapshot()
  editableEntries.value = editableEntries.value.map((e) => ({
    ...e,
    description: cleanActivityDescription(e.description)
  }))
  toast.add({ title: 'Tidied bullet lines', color: 'primary', icon: 'i-lucide-sparkles' })
}

async function exportPayloadToFile(payload: {
  fullName: string
  position: string
  month: number
  year: number
  weekNumber: number
  periodCovered: string
  customFilename?: string
  entries: WarEntry[]
}): Promise<string | null> {
  const response = await fetch('/api/war/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: payload.fullName,
      position: payload.position,
      month: payload.month,
      year: payload.year,
      weekNumber: payload.weekNumber,
      periodCovered: payload.periodCovered,
      customFilename: payload.customFilename,
      entries: payload.entries.map((e) => ({
        date: e.date,
        description: e.description,
        startTime: e.startTime,
        endTime: e.endTime,
        duration: e.duration,
        remarks: e.remarks
      }))
    })
  })

  if (!response.ok) {
    let message = `Could not export Excel file (HTTP ${response.status}). Check your entries and try again.`
    try {
      const json = await response.json()
      message = json?.statusMessage || json?.message || message
    } catch {
      // ignore
    }
    notifyError(message, 'EXPORT_FAILED')
    return null
  }

  const blob = await response.blob()
  const filename = response.headers.get('X-War-Filename') || resolvedDownloadFilename.value

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)

  return filename
}

async function handleExport() {
  if (!preview.value) return
  errorMessage.value = ''
  errorCode.value = ''

  if (!fullName.value.trim() || !position.value.trim()) {
    notifyError('Add your Full Name and Position in Settings before downloading.', 'INVALID_INPUT')
    return
  }

  exporting.value = true
  try {
    const filename = await exportPayloadToFile({
      fullName: fullName.value,
      position: position.value,
      month: preview.value.month,
      year: preview.value.year,
      weekNumber: effectiveWeekNumber.value,
      periodCovered: editablePeriodCovered.value,
      customFilename: filenameEditedByUser.value ? customFilename.value : undefined,
      entries: editableEntries.value
    })
    if (!filename) return

    historyRecords.value = addHistoryRecord(historyRecords.value, {
      filename,
      sourceType: preview.value.sourceType,
      sheetUrl: sheetUrl.value,
      sheetName: sheetName.value,
      fullName: fullName.value,
      position: position.value,
      month: preview.value.month,
      year: preview.value.year,
      weekNumber: effectiveWeekNumber.value,
      periodCovered: editablePeriodCovered.value,
      totalHours: totalHours.value,
      entries: editableEntries.value
    })

    lastExport.value = {
      filename,
      periodCovered: editablePeriodCovered.value,
      totalHours: totalHours.value
    }
    currentView.value = 'success'
  } catch (err) {
    const parsed = extractApiError(err)
    notifyError(parsed.message, parsed.code)
  } finally {
    exporting.value = false
  }
}

function handleOpenHistory(record: WarHistoryRecord) {
  fullName.value = record.fullName
  position.value = record.position
  sheetName.value = record.sheetName || sheetName.value
  if (record.sheetUrl) sheetUrl.value = record.sheetUrl
  month.value = record.month
  year.value = record.year
  weekNumber.value = record.weekNumber
  weekOverride.value = ''

  preview.value = {
    spreadsheetId: null,
    sourceType: record.sourceType,
    month: record.month,
    year: record.year,
    weekNumber: record.weekNumber,
    effectiveWeekNumber: record.weekNumber,
    periodCovered: record.periodCovered,
    weekDates: record.entries.map((e) => e.date),
    entries: record.entries.map((e) => ({ ...e })),
    totalHours: record.totalHours,
    unparsedTabs: [],
    duplicateTabs: [],
    matchedRowFound: true,
    totalParsedDateTabs: 0
  }
  editableEntries.value = record.entries.map((e) => ({ ...e }))
  editablePeriodCovered.value = record.periodCovered
  customFilename.value = record.filename
  filenameEditedByUser.value = record.filename !== defaultFilename.value
  undoStack.value = []
  currentView.value = 'week'
  toast.add({
    title: 'Opened from history',
    description: record.filename,
    color: 'primary',
    icon: 'i-lucide-history'
  })
}

async function handleDownloadHistory(record: WarHistoryRecord) {
  downloadingHistoryId.value = record.id
  try {
    const filename = await exportPayloadToFile({
      fullName: record.fullName,
      position: record.position,
      month: record.month,
      year: record.year,
      weekNumber: record.weekNumber,
      periodCovered: record.periodCovered,
      customFilename: record.filename,
      entries: record.entries
    })
    if (filename) {
      toast.add({
        title: 'Report re-downloaded',
        description: filename,
        color: 'success',
        icon: 'i-lucide-download'
      })
    }
  } finally {
    downloadingHistoryId.value = null
  }
}

function handleRemoveHistory(id: string) {
  historyRecords.value = removeHistoryRecord(historyRecords.value, id)
  toast.add({ title: 'Removed from history', color: 'neutral', icon: 'i-lucide-trash-2' })
}

function handleClearHistory() {
  historyRecords.value = clearHistory()
  toast.add({ title: 'Cleared report history', color: 'neutral', icon: 'i-lucide-trash-2' })
}

function handleSettingsSaved() {
  setupCompleted.value = true
  toast.add({ title: 'Settings saved', description: 'Stored locally in your browser.', color: 'success', icon: 'i-lucide-check' })
  currentView.value = 'dashboard'
}
</script>

<template>
  <div class="app-canvas flex min-h-screen flex-col">
    <!-- Gradient Header (gradient reserved for header & success screen only) -->
    <header class="brand-hero-gradient shadow-sm">
      <div class="mx-auto max-w-6xl px-4 py-4 sm:px-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            class="flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded-xl"
            @click="navigateTo(setupCompleted ? 'dashboard' : 'setup')"
          >
            <AppLogo :size="40" class="text-white" />
            <div>
              <h1 class="text-lg font-bold leading-tight tracking-tight text-white sm:text-xl">
                WAR Generator
              </h1>
              <p class="text-xs text-white/80">Your week, wrapped up</p>
            </div>
          </button>

          <div class="flex items-center gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-search"
              class="text-white hover:bg-white/15"
              aria-label="Open command menu"
              @click="commandMenuOpen = true"
            >
              <span class="hidden sm:inline">Menu</span>
              <UKbd value="meta" class="hidden bg-white/15 text-white ring-white/25 sm:inline-flex" />
              <UKbd value="k" class="hidden bg-white/15 text-white ring-white/25 sm:inline-flex" />
            </UButton>

            <ClientOnly>
              <UButton
                color="neutral"
                variant="ghost"
                size="sm"
                :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
                class="text-white hover:bg-white/15"
                :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
                @click="toggleColorMode"
              />
            </ClientOnly>
          </div>
        </div>

        <!-- Primary Navigation Pills (shown once setup is complete) -->
        <nav
          v-if="setupCompleted"
          aria-label="Primary navigation"
          class="mt-4 flex gap-1.5 overflow-x-auto pb-0.5"
        >
          <button
            v-for="item in navItems"
            :key="item.view"
            type="button"
            :disabled="item.disabled"
            class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            :class="[
              currentView === item.view
                ? 'bg-white text-leaf-800 shadow-xs'
                : item.disabled
                  ? 'cursor-not-allowed text-white/40'
                  : 'text-white/85 hover:bg-white/15 hover:text-white'
            ]"
            @click="navigateTo(item.view)"
          >
            <UIcon :name="item.icon" class="size-3.5" />
            {{ item.label }}
          </button>
        </nav>
      </div>
    </header>

    <!-- Main Content -->
    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 sm:pb-12 lg:py-8">
      <!-- Global Error Banner with helpful guidance -->
      <UAlert
        v-if="errorMessage && currentView !== 'setup'"
        color="error"
        variant="subtle"
        icon="i-lucide-alert-octagon"
        title="Something got in the way"
        :description="errorMessage"
        close
        class="mb-5"
        @update:open="errorMessage = ''"
      >
        <template v-if="showUploadHighlight" #actions>
          <UButton color="error" variant="outline" size="xs" @click="navigateTo('dashboard')">
            Upload .xlsx instead
          </UButton>
        </template>
      </UAlert>

      <!-- Week Tab Loading State & Skeleton -->
      <div v-if="loadingPreview" class="space-y-5" role="status" aria-live="polite" aria-label="Loading week data">
        <UCard class="app-card border shadow-xs">
          <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-4">
              <div class="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UIcon name="i-lucide-loader-circle" class="size-7 animate-spin" />
              </div>
              <div class="space-y-1.5">
                <p class="text-base font-semibold text-highlighted">Loading your week…</p>
                <p class="text-sm text-muted">
                  Reading your Column A entries for Week {{ weekNumber }} · {{ year }}. Hang tight!
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <USkeleton class="h-12 w-28 rounded-xl" />
              <USkeleton class="h-10 w-32 rounded-lg" />
            </div>
          </div>

          <div class="mt-5 grid grid-cols-1 gap-3 border-t border-default pt-4 md:grid-cols-12">
            <USkeleton class="h-9 rounded-lg md:col-span-5" />
            <USkeleton class="h-9 rounded-lg md:col-span-7" />
          </div>
        </UCard>

        <div class="space-y-1.5">
          <USkeleton class="h-6 w-48 rounded-md" />
          <USkeleton class="h-4 w-72 max-w-full rounded-md" />
        </div>

        <div class="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-5">
          <UCard v-for="day in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']" :key="day" class="app-card border shadow-xs">
            <div class="space-y-3">
              <div class="flex items-start justify-between">
                <div class="space-y-1.5">
                  <p class="text-xs font-semibold uppercase tracking-wide text-muted">{{ day }}</p>
                  <USkeleton class="h-5 w-16 rounded-md" />
                </div>
                <USkeleton class="h-5 w-16 rounded-full" />
              </div>
              <div class="space-y-2 py-2">
                <USkeleton class="h-3 w-full rounded" />
                <USkeleton class="h-3 w-5/6 rounded" />
                <USkeleton class="h-3 w-4/6 rounded" />
              </div>
              <div class="flex items-center justify-between border-t border-default/70 pt-2.5">
                <USkeleton class="h-3.5 w-12 rounded" />
                <USkeleton class="h-3.5 w-10 rounded" />
              </div>
            </div>
          </UCard>
        </div>
      </div>

      <Transition v-else name="view-fade" mode="out-in">
        <SetupWizard
          v-if="currentView === 'setup'"
          key="setup"
          v-model:sheet-url="sheetUrl"
          v-model:sheet-name="sheetName"
          v-model:full-name="fullName"
          v-model:position="position"
          :available-names="availableNames"
          :loading-names="loadingNames"
          :uploaded-file-name="uploadedFileName"
          :error-message="errorMessage"
          :show-upload-highlight="showUploadHighlight"
          @load-names="handleLoadNames"
          @upload-file="handleUploadFile"
          @complete="handleCompleteSetup"
        />

        <DashboardView
          v-else-if="currentView === 'dashboard'"
          key="dashboard"
          v-model:month="month"
          v-model:year="year"
          v-model:week-number="weekNumber"
          v-model:week-override="weekOverride"
          :full-name="fullName"
          :sheet-name="sheetName"
          :position="position"
          :sheet-url="sheetUrl"
          :uploaded-file-name="uploadedFileName"
          :custom-filename="customFilename"
          :default-filename="defaultFilename"
          :available-weeks="availableWeeks"
          :loading-weeks="loadingWeeks"
          :loading-preview="loadingPreview"
          :history-count="historyRecords.length"
          :last-report-period="historyRecords[0]?.periodCovered ?? null"
          @update:custom-filename="handleUpdateCustomFilename"
          @reset-filename="handleResetFilename"
          @select-week="handleSelectWeek"
          @load-weeks="handleLoadWeeks(false)"
          @generate-week="handleLoadPreview"
          @upload-file="handleUploadFile"
          @open-history="navigateTo('history')"
          @open-settings="navigateTo('settings')"
        />

        <WeekTimeline
          v-else-if="currentView === 'week' && preview"
          key="week"
          v-model:period-covered="editablePeriodCovered"
          :entries="editableEntries"
          :custom-filename="customFilename"
          :default-filename="defaultFilename"
          :unparsed-tabs="preview.unparsedTabs"
          :duplicate-tabs="preview.duplicateTabs"
          :matched-row-found="preview.matchedRowFound"
          :total-parsed-date-tabs="preview.totalParsedDateTabs"
          :source-type="preview.sourceType"
          :can-undo="undoStack.length > 0"
          :exporting="exporting"
          @update:custom-filename="handleUpdateCustomFilename"
          @reset-filename="handleResetFilename"
          @edit-day="handleOpenEditDay"
          @add-row="handleAddDay"
          @clean-all="handleCleanAllBullets"
          @undo="handleUndo"
          @open-preview="navigateTo('preview')"
          @export="handleExport"
        />

        <!-- Empty state if user navigates to Week tab before data is loaded -->
        <UCard v-else-if="currentView === 'week' && !preview" key="week-empty" class="app-card border shadow-xs">
          <div class="flex flex-col items-center justify-center py-12 text-center">
            <div class="mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <UIcon name="i-lucide-calendar-search" class="size-7" />
            </div>
            <h3 class="text-lg font-semibold text-highlighted">No week loaded yet</h3>
            <p class="mt-1 max-w-sm text-sm text-muted">
              Load your selected week from your Google Sheet or uploaded <code>.xlsx</code> file to view Monday–Friday cards.
            </p>
            <div class="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <UButton
                color="primary"
                icon="i-lucide-sparkles"
                @click="handleLoadPreview"
              >
                Load this week
              </UButton>
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-arrow-left"
                @click="navigateTo('dashboard')"
              >
                Back to dashboard
              </UButton>
            </div>
          </div>
        </UCard>

        <ExcelGridPreview
          v-else-if="currentView === 'preview' && preview"
          key="preview"
          :full-name="fullName"
          :position="position"
          :period-covered="editablePeriodCovered"
          :entries="editableEntries"
          :custom-filename="customFilename"
          :default-filename="defaultFilename"
          :exporting="exporting"
          @update:custom-filename="handleUpdateCustomFilename"
          @reset-filename="handleResetFilename"
          @edit-day="handleOpenEditDay"
          @back-to-week="navigateTo('week')"
          @export="handleExport"
        />

        <SuccessScreen
          v-else-if="currentView === 'success' && lastExport"
          key="success"
          :filename="lastExport.filename"
          :period-covered="lastExport.periodCovered"
          :total-hours="lastExport.totalHours"
          :exporting="exporting"
          @download-again="handleExport"
          @open-history="navigateTo('history')"
          @back-to-week="navigateTo('week')"
        />

        <HistoryView
          v-else-if="currentView === 'history'"
          key="history"
          :records="historyRecords"
          :downloading-id="downloadingHistoryId"
          @open="handleOpenHistory"
          @download="handleDownloadHistory"
          @remove="handleRemoveHistory"
          @clear="handleClearHistory"
          @go-dashboard="navigateTo('dashboard')"
        />

        <SettingsView
          v-else-if="currentView === 'settings'"
          key="settings"
          v-model:sheet-url="sheetUrl"
          v-model:sheet-name="sheetName"
          v-model:full-name="fullName"
          v-model:position="position"
          :available-names="availableNames"
          :loading-names="loadingNames"
          :is-dark="isDark"
          @load-names="handleLoadNames"
          @toggle-theme="toggleColorMode"
          @rerun-setup="navigateTo('setup')"
          @saved="handleSettingsSaved"
        />
      </Transition>
    </main>

    <!-- Credits Footer -->
    <footer class="border-t border-default bg-default/60 pb-24 sm:pb-0">
      <div class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:px-6">
        <div class="flex items-center gap-2">
          <AppLogo :size="20" class="text-primary" />
          <span>WAR Generator — Your week, wrapped up</span>
        </div>
        <p>
          Built by <span class="font-semibold text-highlighted">Ashly Omañada</span> · © {{ new Date().getFullYear() }}
        </p>
      </div>
    </footer>

    <!-- Sticky Mobile Action Bar -->
    <div
      v-if="currentView === 'dashboard' || currentView === 'week' || currentView === 'preview'"
      class="app-card fixed inset-x-0 bottom-0 z-30 border-t px-4 py-3 shadow-lg sm:hidden"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[11px] font-medium uppercase tracking-wide text-muted">
            {{ currentView === 'dashboard' ? 'Selected week' : 'Total hours' }}
          </p>
          <p class="truncate text-sm font-bold text-highlighted">
            {{ currentView === 'dashboard' ? `Week ${weekNumber} · ${year}` : `${totalHours.toFixed(2)} hrs` }}
          </p>
        </div>

        <UButton
          v-if="currentView === 'dashboard'"
          color="primary"
          size="md"
          icon="i-lucide-sparkles"
          :loading="loadingPreview"
          @click="handleLoadPreview"
        >
          Generate
        </UButton>
        <UButton
          v-else
          color="primary"
          size="md"
          icon="i-lucide-download"
          :loading="exporting"
          :disabled="editableEntries.length === 0"
          @click="handleExport"
        >
          Download
        </UButton>
      </div>
    </div>

    <!-- Side Panel Editor (opens when clicking any day card or grid row) -->
    <DayEditSlideover
      v-model:open="editOpen"
      :entry="editingEntry"
      :index="editIndex"
      :can-undo="undoStack.length > 0"
      @update="handleUpdateDay"
      @remove="handleRemoveDay"
      @undo="handleUndo"
    />

    <!-- Ctrl+K Command Menu -->
    <CommandMenu
      v-model:open="commandMenuOpen"
      :has-preview="Boolean(preview)"
      :can-undo="undoStack.length > 0"
      :is-dark="isDark"
      @navigate="navigateTo"
      @generate="handleQuickGenerateShortcut"
      @clean-bullets="handleCleanAllBullets"
      @undo="handleUndo"
      @toggle-theme="toggleColorMode"
      @open-setup="navigateTo('setup')"
    />
  </div>
</template>
