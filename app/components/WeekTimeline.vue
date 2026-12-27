<script setup lang="ts">
import { computed } from 'vue'
import type { DuplicateDateTab, WarEntry } from '../../shared/types/war'
import { MONTH_NAMES } from '../../shared/utils/week'

const props = defineProps<{
  entries: WarEntry[]
  periodCovered: string
  customFilename: string
  defaultFilename: string
  unparsedTabs: string[]
  duplicateTabs: DuplicateDateTab[]
  matchedRowFound: boolean
  totalParsedDateTabs: number
  sourceType: 'google_sheet' | 'uploaded_xlsx'
  canUndo: boolean
  exporting: boolean
}>()

const emit = defineEmits<{
  'update:periodCovered': [value: string]
  'update:customFilename': [value: string]
  resetFilename: []
  editDay: [index: number]
  addRow: []
  cleanAll: []
  undo: []
  openPreview: []
  export: []
}>()

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function formatCardDate(iso: string): { weekday: string; shortDate: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return { weekday: 'Day', shortDate: iso || 'No date' }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const weekday = WEEKDAYS[d.getUTCDay()] ?? 'Day'
  const monthShort = (MONTH_NAMES[d.getUTCMonth()] ?? '').slice(0, 3)
  return { weekday, shortDate: `${monthShort} ${d.getUTCDate()}` }
}

function getDayStatus(entry: WarEntry): {
  key: 'ready' | 'review' | 'missing' | 'holiday' | 'leave'
  label: string
  color: 'success' | 'warning' | 'error' | 'info'
  icon: string
  borderClass: string
  tintClass: string
} {
  if (entry.dayType === 'holiday') {
    return {
      key: 'holiday',
      label: 'Holiday',
      color: 'info',
      icon: 'i-lucide-calendar-off',
      borderClass: 'border-info/40 hover:border-info',
      tintClass: 'bg-info/5'
    }
  }
  if (entry.dayType === 'leave') {
    return {
      key: 'leave',
      label: 'Leave',
      color: 'info',
      icon: 'i-lucide-palm-tree',
      borderClass: 'border-info/40 hover:border-info',
      tintClass: 'bg-info/5'
    }
  }
  if (entry.isMissing || !entry.description.trim()) {
    return {
      key: 'missing',
      label: 'Missing',
      color: 'error',
      icon: 'i-lucide-alert-circle',
      borderClass: 'border-error/45 hover:border-error',
      tintClass: 'bg-error/5'
    }
  }
  if (entry.needsReview) {
    return {
      key: 'review',
      label: 'Needs review',
      color: 'warning',
      icon: 'i-lucide-alert-triangle',
      borderClass: 'border-warning/45 hover:border-warning',
      tintClass: 'bg-warning/5'
    }
  }
  return {
    key: 'ready',
    label: 'Ready',
    color: 'success',
    icon: 'i-lucide-check-circle-2',
    borderClass: 'border-primary/35 hover:border-primary',
    tintClass: 'bg-primary/5'
  }
}

const readyCount = computed(() =>
  props.entries.filter((e) => {
    const status = getDayStatus(e).key
    return status === 'ready' || status === 'holiday' || status === 'leave'
  }).length
)

const totalHours = computed(() =>
  Math.round(
    props.entries.reduce(
      (sum, entry) =>
        sum + (typeof entry.duration === 'number' && Number.isFinite(entry.duration) ? entry.duration : 0),
      0
    ) * 100
  ) / 100
)

function snippetLines(desc: string): string[] {
  if (!desc.trim()) return []
  return desc
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4)
}
</script>

<template>
  <div class="space-y-5">
    <!-- Top Summary Card with Progress Ring -->
    <UCard class="app-card border shadow-xs">
      <div class="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <ProgressRing :completed="readyCount" :total="entries.length" :size="68" />

        <div class="flex flex-wrap items-center gap-3">
          <div class="rounded-xl bg-elevated/60 px-4 py-2 text-right">
            <p class="text-[11px] font-medium uppercase tracking-wide text-muted">Total hours</p>
            <p class="text-xl font-bold text-highlighted">{{ totalHours.toFixed(2) }} <span class="text-sm font-medium text-muted">hrs</span></p>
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
              @click="emit('cleanAll')"
            >
              Tidy bullets
            </UButton>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-grid-3x3"
              @click="emit('openPreview')"
            >
              Excel preview
            </UButton>
            <UButton
              color="primary"
              size="md"
              icon="i-lucide-download"
              :loading="exporting"
              :disabled="entries.length === 0"
              class="hidden sm:inline-flex"
              @click="emit('export')"
            >
              Download .xlsx
            </UButton>
          </div>
        </div>
      </div>

      <!-- Period & Editable Download Filename -->
      <div class="mt-5 grid grid-cols-1 gap-3 border-t border-default pt-4 md:grid-cols-12">
        <UFormField label="Period covered (cell B3)" class="md:col-span-5">
          <UInput
            id="week-period"
            size="sm"
            class="w-full"
            :model-value="periodCovered"
            @update:model-value="emit('update:periodCovered', String($event ?? ''))"
          />
        </UFormField>

        <UFormField label="Download filename (editable)" class="md:col-span-7">
          <div class="flex gap-2">
            <UInput
              id="week-filename"
              size="sm"
              icon="i-lucide-file-pen-line"
              class="flex-1 font-mono text-xs"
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
              title="Reset to default filename"
              @click="emit('resetFilename')"
            >
              Default
            </UButton>
          </div>
        </UFormField>
      </div>
    </UCard>

    <!-- Notices -->
    <div v-if="!matchedRowFound || unparsedTabs.length > 0 || duplicateTabs.length > 0" class="space-y-2.5">
      <UAlert
        v-if="!matchedRowFound"
        color="warning"
        variant="subtle"
        icon="i-lucide-user-x"
        title="We couldn't find your name in this week's tabs"
        description="Open Settings to double-check your Column A sheet name, or click any day card below to add entries manually."
      />
      <UAlert
        v-if="unparsedTabs.length > 0"
        color="warning"
        variant="subtle"
        icon="i-lucide-calendar-x"
        :title="`${unparsedTabs.length} tab(s) couldn't be parsed as dates`"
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
        title="Duplicate date tabs detected"
        :description="duplicateTabs.map((d: DuplicateDateTab) => `${d.date}: ${d.tabs.join(', ')}`).join(' · ')"
      />
    </div>

    <!-- Monday–Friday Timeline Header -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-lg font-semibold text-highlighted">Your week at a glance</h3>
        <p class="text-xs text-muted">
          Click any day card to edit details in a side panel. Changes autosave immediately.
        </p>
      </div>
      <div class="flex items-center gap-2 text-xs text-muted">
        <UBadge color="neutral" variant="subtle" size="xs">
          {{ sourceType === 'google_sheet' ? 'Google Sheet' : 'Uploaded .xlsx' }} · {{ totalParsedDateTabs }} tabs
        </UBadge>
        <UButton
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-plus"
          @click="emit('addRow')"
        >
          Add day
        </UButton>
      </div>
    </div>

    <!-- Day Cards (stacked on mobile, responsive timeline on desktop) -->
    <div class="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-5">
      <button
        v-for="(entry, index) in entries"
        :key="`${index}-${entry.date}`"
        type="button"
        class="group flex h-full w-full flex-col rounded-2xl border p-4 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :class="[getDayStatus(entry).borderClass, getDayStatus(entry).tintClass, 'bg-default shadow-xs']"
        @click="emit('editDay', index)"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="text-xs font-semibold uppercase tracking-wide text-muted">
              {{ formatCardDate(entry.date).weekday }}
            </p>
            <p class="text-lg font-bold text-highlighted">
              {{ formatCardDate(entry.date).shortDate }}
            </p>
          </div>
          <UBadge
            :color="getDayStatus(entry).color"
            :icon="getDayStatus(entry).icon"
            variant="soft"
            size="xs"
          >
            {{ getDayStatus(entry).label }}
          </UBadge>
        </div>

        <div class="mt-3 flex-1 space-y-1 text-xs leading-relaxed text-default">
          <template v-if="snippetLines(entry.description).length > 0">
            <p
              v-for="(line, li) in snippetLines(entry.description)"
              :key="li"
              class="line-clamp-2"
            >
              {{ line }}
            </p>
            <p v-if="entry.description.split('\n').filter((l: string) => l.trim()).length > 4" class="text-[11px] font-medium text-primary">
              + more items…
            </p>
          </template>
          <p v-else-if="entry.dayType === 'holiday'" class="italic text-muted">
            Marked as Holiday — excluded from total hours.
          </p>
          <p v-else-if="entry.dayType === 'leave'" class="italic text-muted">
            Marked as Leave — excluded from total hours.
          </p>
          <p v-else class="italic text-muted">
            No tasks recorded yet. Click to add or mark as holiday/leave.
          </p>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-default/70 pt-2.5 text-xs">
          <span class="font-semibold text-highlighted">
            {{ entry.duration !== null ? `${entry.duration} hrs` : '—' }}
          </span>
          <span class="inline-flex items-center gap-1 font-medium text-primary opacity-80 transition-opacity group-hover:opacity-100">
            Edit <UIcon name="i-lucide-chevron-right" class="size-3.5" />
          </span>
        </div>
      </button>
    </div>
  </div>
</template>
