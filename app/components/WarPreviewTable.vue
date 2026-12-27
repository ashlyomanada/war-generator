<script setup lang="ts">
import { computed } from 'vue'
import type { DayType, DuplicateDateTab, WarEntry } from '../../shared/types/war'
import { cleanActivityDescription } from '../../shared/utils/descriptionCleaner'
import { calculateWorkingHours } from '../../shared/utils/time'
import { buildWarFilename } from '../../shared/utils/week'

const props = defineProps<{
  entries: WarEntry[]
  fullName: string
  position: string
  month: number
  year: number
  effectiveWeekNumber: number
  periodCovered: string
  unparsedTabs: string[]
  duplicateTabs: DuplicateDateTab[]
  matchedRowFound: boolean
  totalParsedDateTabs: number
  sourceType: 'google_sheet' | 'uploaded_xlsx'
  exporting: boolean
  canUndo: boolean
}>()

const emit = defineEmits<{
  'update:entries': [entries: WarEntry[]]
  'update:periodCovered': [value: string]
  snapshot: []
  undo: []
  cleaned: []
  export: []
}>()

const dayTypeItems = [
  { label: 'Work Day', value: 'work' },
  { label: 'Holiday', value: 'holiday' },
  { label: 'Leave', value: 'leave' }
]

const totalHours = computed(() =>
  Math.round(
    props.entries.reduce((sum, entry) => {
      const num =
        typeof entry.duration === 'number' && Number.isFinite(entry.duration) ? entry.duration : 0
      return sum + num
    }, 0) * 100
  ) / 100
)

const reviewCount = computed(
  () => props.entries.filter((e) => e.needsReview && !e.isMissing && (e.dayType ?? 'work') === 'work').length
)
const missingCount = computed(
  () => props.entries.filter((e) => e.isMissing && (e.dayType ?? 'work') === 'work').length
)
const holidayOrLeaveCount = computed(
  () => props.entries.filter((e) => e.dayType === 'holiday' || e.dayType === 'leave').length
)

const outputFilename = computed(() => {
  try {
    return buildWarFilename(props.fullName, props.month, props.year, props.effectiveWeekNumber)
  } catch {
    return 'WAR.xlsx'
  }
})

function updateField<K extends keyof WarEntry>(index: number, field: K, value: WarEntry[K]) {
  const next = props.entries.map((entry, i) => {
    if (i !== index) return entry
    const updated: WarEntry = { ...entry, [field]: value }
    if (field === 'description') {
      const hasText = String(value ?? '').trim().length > 0
      if (hasText && updated.isMissing) {
        updated.isMissing = false
      }
    }
    if ((field === 'startTime' || field === 'endTime') && (updated.dayType ?? 'work') === 'work') {
      const computedHours = calculateWorkingHours(updated.startTime, updated.endTime)
      if (computedHours !== null) {
        updated.duration = computedHours
      }
    }
    return updated
  })
  emit('update:entries', next)
}

function setDayType(index: number, dayType: DayType) {
  emit('snapshot')
  const next = props.entries.map((entry, i) => {
    if (i !== index) return entry
    if (dayType === 'holiday' || dayType === 'leave') {
      const label = dayType === 'holiday' ? 'Holiday' : 'Leave'
      const prevRemark = entry.remarks.trim()
      const nextRemark =
        !prevRemark || prevRemark === 'Holiday' || prevRemark === 'Leave' ? label : prevRemark
      return {
        ...entry,
        dayType,
        startTime: '',
        endTime: '',
        duration: null,
        remarks: nextRemark,
        needsReview: false,
        isMissing: false,
        note: `Marked as ${label} (excluded from worked hours)`
      }
    }
    const restoredStart = entry.startTime || (entry.description.trim() ? '08:00' : '')
    const restoredEnd = entry.endTime || (entry.description.trim() ? '17:00' : '')
    const restoredDuration =
      entry.duration !== null ? entry.duration : calculateWorkingHours(restoredStart, restoredEnd)
    const clearedRemark =
      entry.remarks === 'Holiday' || entry.remarks === 'Leave' ? '' : entry.remarks
    return {
      ...entry,
      dayType: 'work' as const,
      startTime: restoredStart,
      endTime: restoredEnd,
      duration: restoredDuration,
      remarks: clearedRemark,
      isMissing: !entry.description.trim(),
      note: entry.description.trim() ? 'Restored as work day' : 'Missing — left blank'
    }
  })
  emit('update:entries', next)
}

function cleanRowBullets(index: number) {
  emit('snapshot')
  const target = props.entries[index]
  if (!target) return
  updateField(index, 'description', cleanActivityDescription(target.description))
  emit('cleaned')
}

function cleanAllBullets() {
  emit('snapshot')
  const next = props.entries.map((entry) => ({
    ...entry,
    description: cleanActivityDescription(entry.description)
  }))
  emit('update:entries', next)
  emit('cleaned')
}

function updateDuration(index: number, raw: string) {
  const trimmed = raw.trim()
  const parsed = trimmed === '' ? null : Number(trimmed)
  updateField(index, 'duration', parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null)
}

function addRow() {
  emit('snapshot')
  const next: WarEntry[] = [
    ...props.entries,
    {
      date: props.entries[props.entries.length - 1]?.date || '',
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
  emit('update:entries', next)
}

function removeRow(index: number) {
  emit('snapshot')
  const next = props.entries.filter((_, i) => i !== index)
  emit('update:entries', next)
}

function getStatusBadge(entry: WarEntry): { label: string; color: 'success' | 'warning' | 'error' | 'info' | 'neutral'; icon: string } {
  if (entry.dayType === 'holiday') {
    return { label: 'Holiday', color: 'info', icon: 'i-lucide-calendar-off' }
  }
  if (entry.dayType === 'leave') {
    return { label: 'Leave', color: 'info', icon: 'i-lucide-palm-tree' }
  }
  if (entry.isMissing) {
    return { label: 'Missing', color: 'error', icon: 'i-lucide-alert-circle' }
  }
  if (entry.needsReview) {
    return { label: 'Needs review', color: 'warning', icon: 'i-lucide-eye' }
  }
  if (entry.source === 'next_day_last') {
    return { label: 'Next-day Last', color: 'success', icon: 'i-lucide-check-circle-2' }
  }
  return { label: 'Manual', color: 'neutral', icon: 'i-lucide-pencil' }
}

function getRowSurfaceClass(entry: WarEntry): string {
  if (entry.dayType === 'holiday' || entry.dayType === 'leave') {
    return 'bg-info/5'
  }
  if (entry.isMissing) {
    return 'bg-error/5'
  }
  if (entry.needsReview) {
    return 'bg-warning/5'
  }
  return ''
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <UIcon name="i-lucide-file-spreadsheet" class="size-5 text-primary" />
            <h2 class="text-base font-semibold text-highlighted">Editable Preview</h2>
            <UBadge color="neutral" variant="subtle">
              {{ sourceType === 'google_sheet' ? 'Google Sheet' : 'Uploaded .xlsx' }}
            </UBadge>
            <UBadge color="primary" variant="subtle">
              {{ totalHours.toFixed(2) }} hrs
            </UBadge>
          </div>
          <div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>{{ totalParsedDateTabs }} date tabs parsed</span>
            <UBadge v-if="reviewCount > 0" color="warning" variant="soft" size="xs">
              {{ reviewCount }} need review
            </UBadge>
            <UBadge v-if="missingCount > 0" color="error" variant="soft" size="xs">
              {{ missingCount }} missing
            </UBadge>
            <UBadge v-if="holidayOrLeaveCount > 0" color="info" variant="soft" size="xs">
              {{ holidayOrLeaveCount }} holiday/leave
            </UBadge>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-undo-2"
            :disabled="!canUndo"
            @click="emit('undo')"
          >
            Undo
          </UButton>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-sparkles"
            @click="cleanAllBullets"
          >
            Clean Bullets
          </UButton>
          <UButton
            color="primary"
            icon="i-lucide-download"
            :loading="exporting"
            :disabled="entries.length === 0"
            @click="emit('export')"
          >
            {{ exporting ? 'Generating…' : 'Download .xlsx' }}
          </UButton>
        </div>
      </div>
    </template>

    <!-- Metadata bar mirroring B1, B2, B3 -->
    <div class="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-default bg-elevated/50 p-3.5 md:grid-cols-12 md:items-center">
      <div class="text-sm md:col-span-3">
        <span class="font-semibold text-muted">B1 Name:</span>
        <span class="ml-1 text-highlighted">{{ fullName || '—' }}</span>
      </div>
      <div class="text-sm md:col-span-3">
        <span class="font-semibold text-muted">B2 Position:</span>
        <span class="ml-1 text-highlighted">{{ position || '—' }}</span>
      </div>
      <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2 md:col-span-6">
        <label for="period-covered" class="shrink-0 text-sm font-semibold text-muted">B3 Period:</label>
        <UInput
          id="period-covered"
          size="sm"
          class="flex-1"
          :model-value="periodCovered"
          @focus="emit('snapshot')"
          @update:model-value="emit('update:periodCovered', String($event ?? ''))"
        />
      </div>
    </div>

    <div class="mb-4 flex items-center gap-2 rounded-md border border-default bg-default px-3 py-2 text-xs text-muted">
      <UIcon name="i-lucide-file-text" class="size-4 shrink-0" />
      <span class="truncate font-mono text-default">{{ outputFilename }}</span>
    </div>

    <!-- Warnings / Notices -->
    <div class="mb-4 space-y-2.5">
      <UAlert
        v-if="!matchedRowFound"
        color="warning"
        variant="subtle"
        icon="i-lucide-user-x"
        title="Name not matched in this week's tabs"
        description="Check 'Name in Sheet' (matched against Column A). Missing days have been left blank."
      />

      <UAlert
        v-if="unparsedTabs.length > 0"
        color="warning"
        variant="subtle"
        icon="i-lucide-calendar-x"
        :title="`${unparsedTabs.length} tab(s) could not be parsed as dates`"
      >
        <template #description>
          <div class="mt-1.5 flex flex-wrap gap-1.5">
            <UBadge v-for="tab in unparsedTabs" :key="tab" color="warning" variant="outline" size="xs" class="font-mono">
              {{ tab }}
            </UBadge>
          </div>
        </template>
      </UAlert>

      <UAlert
        v-if="duplicateTabs.length > 0"
        color="info"
        variant="subtle"
        icon="i-lucide-copy"
        title="Duplicate normalized date tabs detected"
      >
        <template #description>
          <ul class="mt-1 space-y-0.5 text-xs">
            <li v-for="dup in duplicateTabs" :key="dup.date">
              <code class="font-semibold">{{ dup.date }}</code>: {{ dup.tabs.map((t: string) => `"${t}"`).join(', ') }}
            </li>
          </ul>
        </template>
      </UAlert>
    </div>

    <!-- Mobile Card Layout (< md) -->
    <div class="space-y-3 md:hidden">
      <div
        v-for="(entry, index) in entries"
        :key="`m-${index}-${entry.date}`"
        class="space-y-3 rounded-lg border border-default p-3.5"
        :class="getRowSurfaceClass(entry)"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              :color="getStatusBadge(entry).color"
              :icon="getStatusBadge(entry).icon"
              variant="soft"
              size="sm"
            >
              {{ getStatusBadge(entry).label }}
            </UBadge>
            <span class="text-xs text-muted">{{ entry.date || 'No date' }}</span>
          </div>
          <UButton
            color="error"
            variant="ghost"
            size="xs"
            icon="i-lucide-trash-2"
            aria-label="Remove row"
            @click="removeRow(index)"
          />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <UFormField label="Date" size="xs">
            <UInput
              type="date"
              size="sm"
              class="w-full"
              :model-value="entry.date"
              @focus="emit('snapshot')"
              @update:model-value="updateField(index, 'date', String($event ?? ''))"
            />
          </UFormField>
          <UFormField label="Day Type" size="xs">
            <USelect
              size="sm"
              class="w-full"
              :items="dayTypeItems"
              :model-value="entry.dayType ?? 'work'"
              @update:model-value="setDayType(index, $event as DayType)"
            />
          </UFormField>
        </div>

        <UFormField label="Description" size="xs">
          <UTextarea
            :rows="4"
            class="w-full"
            :placeholder="
              entry.dayType === 'holiday' || entry.dayType === 'leave'
                ? 'Optional note (hours excluded from total)'
                : entry.isMissing
                  ? 'Missing — left blank (never invented)'
                  : 'Enter accomplishments...'
            "
            :model-value="entry.description"
            @focus="emit('snapshot')"
            @update:model-value="updateField(index, 'description', String($event ?? ''))"
          />
          <div class="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
            <span class="truncate">{{ entry.note }}</span>
            <UButton
              v-if="entry.description.trim()"
              color="primary"
              variant="link"
              size="xs"
              @click="cleanRowBullets(index)"
            >
              Tidy bullets
            </UButton>
          </div>
        </UFormField>

        <div class="grid grid-cols-3 gap-2">
          <UFormField label="Start" size="xs">
            <UInput
              size="sm"
              placeholder="08:00"
              class="w-full"
              :model-value="entry.startTime"
              @focus="emit('snapshot')"
              @update:model-value="updateField(index, 'startTime', String($event ?? ''))"
            />
          </UFormField>
          <UFormField label="End" size="xs">
            <UInput
              size="sm"
              placeholder="17:00"
              class="w-full"
              :model-value="entry.endTime"
              @focus="emit('snapshot')"
              @update:model-value="updateField(index, 'endTime', String($event ?? ''))"
            />
          </UFormField>
          <UFormField label="Hours" size="xs">
            <UInput
              type="number"
              step="0.5"
              min="0"
              size="sm"
              placeholder="—"
              class="w-full"
              :model-value="entry.duration === null ? '' : entry.duration"
              @focus="emit('snapshot')"
              @update:model-value="updateDuration(index, String($event ?? ''))"
            />
          </UFormField>
        </div>

        <UFormField label="Remarks" size="xs">
          <UInput
            size="sm"
            placeholder="Optional"
            class="w-full"
            :model-value="entry.remarks"
            @focus="emit('snapshot')"
            @update:model-value="updateField(index, 'remarks', String($event ?? ''))"
          />
        </UFormField>
      </div>

      <div class="war-total-row flex items-center justify-between rounded-lg px-4 py-3 text-sm font-bold">
        <span>Overall Total (E64 = SUM(E6:E53))</span>
        <span>{{ totalHours.toFixed(2) }} hrs</span>
      </div>
    </div>

    <!-- Desktop Table Layout (md+) -->
    <div class="hidden overflow-x-auto rounded-lg border border-default md:block">
      <table class="w-full min-w-[900px] border-collapse text-sm">
        <thead>
          <tr class="border-b border-default bg-elevated text-left text-xs font-semibold uppercase tracking-wide text-muted">
            <th class="w-40 p-2.5">Start Date</th>
            <th class="min-w-[340px] p-2.5">Description</th>
            <th class="w-24 p-2.5">Start</th>
            <th class="w-24 p-2.5">End</th>
            <th class="w-24 p-2.5">Hours</th>
            <th class="w-44 p-2.5">Remarks</th>
            <th class="w-12 p-2.5" aria-label="Actions"></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="(entry, index) in entries"
            :key="`d-${index}-${entry.date}`"
            class="align-top transition-colors"
            :class="getRowSurfaceClass(entry)"
          >
            <td class="space-y-1.5 p-2.5">
              <UInput
                type="date"
                size="sm"
                class="w-full"
                :model-value="entry.date"
                @focus="emit('snapshot')"
                @update:model-value="updateField(index, 'date', String($event ?? ''))"
              />
              <USelect
                size="xs"
                class="w-full"
                :items="dayTypeItems"
                :model-value="entry.dayType ?? 'work'"
                @update:model-value="setDayType(index, $event as DayType)"
              />
              <UBadge
                :color="getStatusBadge(entry).color"
                :icon="getStatusBadge(entry).icon"
                variant="soft"
                size="xs"
              >
                {{ getStatusBadge(entry).label }}
              </UBadge>
            </td>

            <td class="p-2.5">
              <UTextarea
                :rows="4"
                class="w-full"
                :placeholder="
                  entry.dayType === 'holiday' || entry.dayType === 'leave'
                    ? 'Optional note (hours excluded from total)'
                    : entry.isMissing
                      ? 'Missing — left blank (never invented)'
                      : 'Enter accomplishments...'
                "
                :model-value="entry.description"
                @focus="emit('snapshot')"
                @update:model-value="updateField(index, 'description', String($event ?? ''))"
              />
              <div class="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
                <span>{{ entry.note }}</span>
                <UButton
                  v-if="entry.description.trim()"
                  color="primary"
                  variant="link"
                  size="xs"
                  class="shrink-0"
                  @click="cleanRowBullets(index)"
                >
                  Tidy bullets
                </UButton>
              </div>
            </td>

            <td class="p-2.5">
              <UInput
                size="sm"
                placeholder="08:00"
                class="w-full"
                :model-value="entry.startTime"
                @focus="emit('snapshot')"
                @update:model-value="updateField(index, 'startTime', String($event ?? ''))"
              />
            </td>

            <td class="p-2.5">
              <UInput
                size="sm"
                placeholder="17:00"
                class="w-full"
                :model-value="entry.endTime"
                @focus="emit('snapshot')"
                @update:model-value="updateField(index, 'endTime', String($event ?? ''))"
              />
            </td>

            <td class="p-2.5">
              <UInput
                type="number"
                step="0.5"
                min="0"
                size="sm"
                placeholder="—"
                class="w-full"
                :model-value="entry.duration === null ? '' : entry.duration"
                @focus="emit('snapshot')"
                @update:model-value="updateDuration(index, String($event ?? ''))"
              />
              <p v-if="entry.duration !== null" class="mt-1 text-[11px] text-muted">
                Excel: {{ entry.duration }}hrs
              </p>
            </td>

            <td class="p-2.5">
              <UInput
                size="sm"
                placeholder="Optional"
                class="w-full"
                :model-value="entry.remarks"
                @focus="emit('snapshot')"
                @update:model-value="updateField(index, 'remarks', String($event ?? ''))"
              />
            </td>

            <td class="p-2.5 text-center align-middle">
              <UButton
                color="error"
                variant="ghost"
                size="xs"
                icon="i-lucide-trash-2"
                aria-label="Remove row"
                @click="removeRow(index)"
              />
            </td>
          </tr>

          <tr class="war-total-row text-sm font-bold">
            <td colspan="4" class="px-3 py-3 text-right">
              Overall Total (Excel E64 = SUM(E6:E53)):
            </td>
            <td class="px-3 py-3">{{ totalHours.toFixed(2) }}</td>
            <td colspan="2" class="px-3 py-3 text-xs font-normal opacity-90">
              Stored as numbers formatted <code>0"hrs"</code>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-plus"
          @click="addRow"
        >
          Add Row
        </UButton>
        <UButton
          color="primary"
          icon="i-lucide-download"
          :loading="exporting"
          :disabled="entries.length === 0"
          @click="emit('export')"
        >
          {{ exporting ? 'Generating…' : 'Download .xlsx' }}
        </UButton>
      </div>
    </template>
  </UCard>
</template>
