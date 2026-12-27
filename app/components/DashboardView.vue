<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AvailableWeekSummary } from '../../shared/types/war'
import { MONTH_NAMES, getWeeksForMonth } from '../../shared/utils/week'

const props = defineProps<{
  fullName: string
  sheetName: string
  position: string
  sheetUrl: string
  uploadedFileName: string
  month: number
  year: number
  weekNumber: number
  weekOverride: string
  customFilename: string
  defaultFilename: string
  availableWeeks: AvailableWeekSummary[]
  loadingWeeks: boolean
  loadingPreview: boolean
  historyCount: number
  lastReportPeriod: string | null
}>()

const emit = defineEmits<{
  'update:month': [value: number]
  'update:year': [value: number]
  'update:weekNumber': [value: number]
  'update:weekOverride': [value: string]
  'update:customFilename': [value: string]
  resetFilename: []
  selectWeek: [week: AvailableWeekSummary]
  loadWeeks: []
  generateWeek: []
  uploadFile: [file: File]
  openHistory: []
  openSettings: []
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const showAdvanced = ref(false)

const firstName = computed(() => {
  const source = props.fullName.trim() || props.sheetName.trim() || 'there'
  return source.split(/\s+/)[0] || 'there'
})

const monthItems = computed(() =>
  MONTH_NAMES.map((name, idx) => ({ label: name, value: idx + 1 }))
)

const yearItems = computed(() => {
  const current = new Date().getFullYear()
  const years = new Set<number>([props.year])
  for (let y = current - 2; y <= current + 2; y++) years.add(y)
  return Array.from(years)
    .sort((a, b) => a - b)
    .map((y) => ({ label: String(y), value: y }))
})

const weekItems = computed(() => {
  try {
    return getWeeksForMonth(props.year, props.month).map((w) => ({
      label: w.label,
      value: w.weekNumber
    }))
  } catch {
    return []
  }
})

const availableWeekItems = computed(() =>
  props.availableWeeks.map((w) => ({
    label: `${w.label} — ${w.entryCount} ${w.entryCount === 1 ? 'entry' : 'entries'}`,
    value: w.monday
  }))
)

const selectedWeekKey = computed(() => {
  const match = props.availableWeeks.find(
    (w) => w.year === props.year && w.month === props.month && w.weekNumber === props.weekNumber
  )
  return match?.monday ?? undefined
})

const activePeriodLabel = computed(() => {
  const found = props.availableWeeks.find(
    (w) => w.year === props.year && w.month === props.month && w.weekNumber === props.weekNumber
  )
  if (found) return found.periodCovered
  const fallback = getWeeksForMonth(props.year, props.month).find(
    (w) => w.weekNumber === props.weekNumber
  )
  return fallback?.periodCovered ?? `${MONTH_NAMES[props.month - 1]} ${props.year} · Week ${props.weekNumber}`
})

function onAvailableWeekChange(monday: string) {
  const found = props.availableWeeks.find((w) => w.monday === monday)
  if (found) emit('selectWeek', found)
}

function onMonthChange(value: number) {
  emit('update:month', value)
  const nextWeeks = getWeeksForMonth(props.year, value)
  if (props.weekNumber > nextWeeks.length) {
    emit('update:weekNumber', 1)
  }
}

function onYearChange(value: number) {
  emit('update:year', value)
  const nextWeeks = getWeeksForMonth(value, props.month)
  if (props.weekNumber > nextWeeks.length) {
    emit('update:weekNumber', 1)
  }
}

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  emit('uploadFile', file)
  input.value = ''
}
</script>

<template>
  <div class="space-y-6">
    <!-- Greeting Hero Card -->
    <UCard class="app-card border shadow-xs">
      <div class="flex flex-col gap-6 p-1 sm:flex-row sm:items-center sm:justify-between sm:p-2">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge color="primary" variant="subtle" size="sm">
              Your week, wrapped up
            </UBadge>
            <UBadge v-if="uploadedFileName" color="info" variant="subtle" size="sm" icon="i-lucide-file-spreadsheet">
              {{ uploadedFileName }}
            </UBadge>
          </div>
          <h2 class="text-3xl font-bold tracking-tight text-highlighted sm:text-4xl">
            Hey {{ firstName }} 👋
          </h2>
          <p class="max-w-xl text-sm text-muted sm:text-base">
            Ready to wrap up <strong class="font-semibold text-highlighted">{{ activePeriodLabel }}</strong>?
            We’ll pull your tasks straight from your sheet and highlight anything that needs a quick look.
          </p>
        </div>

        <div class="flex shrink-0 flex-col gap-2 sm:items-end">
          <UButton
            color="primary"
            size="xl"
            icon="i-lucide-sparkles"
            :loading="loadingPreview"
            class="w-full justify-center sm:w-auto"
            @click="emit('generateWeek')"
          >
            {{ loadingPreview ? 'Loading your week…' : 'Generate this week' }}
          </UButton>
          <span class="hidden items-center gap-1.5 text-xs text-muted sm:inline-flex">
            Press <UKbd value="meta" /> <UKbd value="enter" /> to generate
          </span>
        </div>
      </div>
    </UCard>

    <!-- Week Picker & Filename Grid -->
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <UCard class="app-card border shadow-xs lg:col-span-8">
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <UIcon name="i-lucide-calendar-range" class="size-5 text-primary" />
              <h3 class="text-base font-semibold text-highlighted">Choose a week</h3>
            </div>
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-lucide-refresh-cw"
              :loading="loadingWeeks"
              :disabled="!sheetUrl.trim() && !uploadedFileName"
              @click="emit('loadWeeks')"
            >
              Find latest week
            </UButton>
          </div>
        </template>

        <div class="space-y-4">
          <UFormField
            v-if="availableWeeks.length > 0"
            label="Weeks found in your sheet"
            description="Preselected to the latest week with your entries."
          >
            <USelect
              id="dashboard-available-week"
              size="lg"
              :items="availableWeekItems"
              :model-value="selectedWeekKey"
              placeholder="Pick a week..."
              class="w-full"
              @update:model-value="onAvailableWeekChange(String($event))"
            />
          </UFormField>

          <div v-else class="flex flex-col gap-3 rounded-xl border border-dashed border-default bg-elevated/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="text-sm">
              <p class="font-medium text-highlighted">Want us to find your latest week automatically?</p>
              <p class="text-xs text-muted">We’ll scan Column A for “{{ sheetName }}” and pick the newest week with tasks.</p>
            </div>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-calendar-search"
              :loading="loadingWeeks"
              :disabled="!sheetUrl.trim() && !uploadedFileName"
              @click="emit('loadWeeks')"
            >
              Scan weeks
            </UButton>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <UFormField label="Month" class="sm:col-span-4">
              <USelect
                id="dash-month"
                :items="monthItems"
                :model-value="month"
                class="w-full"
                @update:model-value="onMonthChange(Number($event))"
              />
            </UFormField>
            <UFormField label="Year" class="sm:col-span-3">
              <USelect
                id="dash-year"
                :items="yearItems"
                :model-value="year"
                class="w-full"
                @update:model-value="onYearChange(Number($event))"
              />
            </UFormField>
            <UFormField label="Week" description="Week 1 = first Monday." class="sm:col-span-5">
              <USelect
                id="dash-week"
                :items="weekItems"
                :model-value="weekNumber"
                class="w-full"
                @update:model-value="emit('update:weekNumber', Number($event))"
              />
            </UFormField>
          </div>

          <!-- Rename downloaded file (defaults to generated WAR filename) -->
          <div class="border-t border-default pt-4">
            <UFormField
              label="Download filename"
              description="Pre-filled with the default name — edit anytime if you need a custom filename."
            >
              <div class="flex flex-col gap-2 sm:flex-row">
                <UInput
                  id="dash-filename"
                  icon="i-lucide-file-pen-line"
                  class="flex-1 font-mono text-sm"
                  :model-value="customFilename"
                  :placeholder="defaultFilename"
                  @update:model-value="emit('update:customFilename', String($event ?? ''))"
                />
                <UButton
                  v-if="customFilename !== defaultFilename"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-rotate-ccw"
                  @click="emit('resetFilename')"
                >
                  Use default
                </UButton>
              </div>
            </UFormField>
          </div>

          <div class="pt-1">
            <UButton
              color="neutral"
              variant="link"
              size="xs"
              :icon="showAdvanced ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
              @click="showAdvanced = !showAdvanced"
            >
              {{ showAdvanced ? 'Hide week number override' : 'Override week number or upload .xlsx' }}
            </UButton>

            <div v-if="showAdvanced" class="mt-3 grid grid-cols-1 gap-3 rounded-xl bg-elevated/40 p-3.5 sm:grid-cols-2">
              <UFormField
                label="Override WEEK_N"
                description="Changes only the week number inside the default filename."
              >
                <UInput
                  id="dash-week-override"
                  type="number"
                  min="1"
                  max="53"
                  :placeholder="`Auto (${weekNumber})`"
                  class="w-full"
                  :model-value="weekOverride"
                  @update:model-value="emit('update:weekOverride', String($event ?? ''))"
                />
              </UFormField>

              <div class="flex flex-col justify-end">
                <input
                  ref="fileInputRef"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  class="hidden"
                  @change="onFileSelected"
                />
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-file-up"
                  class="w-full justify-center"
                  @click="fileInputRef?.click()"
                >
                  Upload .xlsx fallback
                </UButton>
              </div>
            </div>
          </div>
        </div>
      </UCard>

      <!-- Side Summary Cards -->
      <div class="space-y-4 lg:col-span-4">
        <UCard class="app-card border shadow-xs">
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-highlighted">Saved profile</h3>
              <UButton
                color="primary"
                variant="link"
                size="xs"
                @click="emit('openSettings')"
              >
                Edit
              </UButton>
            </div>
            <dl class="space-y-2 text-sm">
              <div class="flex items-center justify-between gap-2">
                <dt class="text-muted">Sheet name</dt>
                <dd class="font-medium text-highlighted">{{ sheetName || '—' }}</dd>
              </div>
              <div class="flex items-center justify-between gap-2">
                <dt class="text-muted">Full name</dt>
                <dd class="truncate font-medium text-highlighted">{{ fullName || '—' }}</dd>
              </div>
              <div class="flex items-center justify-between gap-2">
                <dt class="text-muted">Position</dt>
                <dd class="truncate font-medium text-highlighted">{{ position || '—' }}</dd>
              </div>
            </dl>
          </div>
        </UCard>

        <UCard class="app-card border shadow-xs">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-sm font-semibold text-highlighted">Past reports</p>
              <p class="mt-0.5 text-xs text-muted">
                {{
                  historyCount > 0
                    ? `${historyCount} saved locally${lastReportPeriod ? ` · Last: ${lastReportPeriod}` : ''}`
                    : 'Your downloaded reports will appear here.'
                }}
              </p>
            </div>
            <UBadge color="primary" variant="subtle">{{ historyCount }}</UBadge>
          </div>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-history"
            class="mt-3 w-full justify-center"
            @click="emit('openHistory')"
          >
            Open history
          </UButton>
        </UCard>
      </div>
    </div>
  </div>
</template>
