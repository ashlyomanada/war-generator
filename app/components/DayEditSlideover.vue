<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { DayType, WarEntry } from '../../shared/types/war'
import { cleanActivityDescription } from '../../shared/utils/descriptionCleaner'
import { calculateWorkingHours } from '../../shared/utils/time'
import { MONTH_NAMES } from '../../shared/utils/week'

const props = defineProps<{
  open: boolean
  entry: WarEntry | null
  index: number
  canUndo: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  update: [index: number, entry: WarEntry, pushUndo: boolean]
  remove: [index: number]
  undo: []
}>()

const autosaveLabel = ref('All changes autosave')
let saveTimer: ReturnType<typeof setTimeout> | null = null
let pendingUndoForFocus = true

watch(
  () => props.open,
  (val) => {
    if (val) {
      autosaveLabel.value = 'All changes autosave'
      pendingUndoForFocus = true
    }
  }
)

const headingDate = computed(() => {
  if (!props.entry?.date) return 'Edit day'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(props.entry.date)
  if (!m) return props.entry.date
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  return `${weekdays[d.getUTCDay()]}, ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}`
})

const dayTypeOptions: Array<{ value: DayType; label: string; icon: string }> = [
  { value: 'work', label: 'Work day', icon: 'i-lucide-briefcase' },
  { value: 'holiday', label: 'Holiday', icon: 'i-lucide-calendar-off' },
  { value: 'leave', label: 'Leave', icon: 'i-lucide-palm-tree' }
]

function markAutosaved() {
  autosaveLabel.value = 'Saving…'
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    autosaveLabel.value = 'Saved'
  }, 180)
}

function patchEntry(patch: Partial<WarEntry>, forceUndo = false) {
  if (!props.entry) return
  const shouldPushUndo = forceUndo || pendingUndoForFocus
  pendingUndoForFocus = false

  const updated: WarEntry = { ...props.entry, ...patch }
  if ('description' in patch) {
    if (updated.description.trim().length > 0 && updated.isMissing) {
      updated.isMissing = false
    }
    if (!updated.description.trim() && (updated.dayType ?? 'work') === 'work') {
      updated.isMissing = true
    }
  }
  if (('startTime' in patch || 'endTime' in patch) && (updated.dayType ?? 'work') === 'work') {
    const hours = calculateWorkingHours(updated.startTime, updated.endTime)
    if (hours !== null) updated.duration = hours
  }

  emit('update', props.index, updated, shouldPushUndo)
  markAutosaved()
}

function selectDayType(dayType: DayType) {
  if (!props.entry) return
  if (dayType === 'holiday' || dayType === 'leave') {
    const label = dayType === 'holiday' ? 'Holiday' : 'Leave'
    const prevRemark = props.entry.remarks.trim()
    patchEntry(
      {
        dayType,
        startTime: '',
        endTime: '',
        duration: null,
        remarks: !prevRemark || prevRemark === 'Holiday' || prevRemark === 'Leave' ? label : prevRemark,
        needsReview: false,
        isMissing: false,
        note: `Marked as ${label} (excluded from worked hours)`
      },
      true
    )
    return
  }

  const restoredStart = props.entry.startTime || (props.entry.description.trim() ? '08:00' : '')
  const restoredEnd = props.entry.endTime || (props.entry.description.trim() ? '17:00' : '')
  const restoredDuration =
    props.entry.duration !== null
      ? props.entry.duration
      : calculateWorkingHours(restoredStart, restoredEnd)
  const clearedRemark =
    props.entry.remarks === 'Holiday' || props.entry.remarks === 'Leave' ? '' : props.entry.remarks

  patchEntry(
    {
      dayType: 'work',
      startTime: restoredStart,
      endTime: restoredEnd,
      duration: restoredDuration,
      remarks: clearedRemark,
      isMissing: !props.entry.description.trim(),
      note: props.entry.description.trim() ? 'Work day' : 'Missing — left blank'
    },
    true
  )
}

function updateDuration(raw: string) {
  const trimmed = raw.trim()
  const parsed = trimmed === '' ? null : Number(trimmed)
  patchEntry({
    duration: parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null
  })
}

function handleCleanBullets() {
  if (!props.entry) return
  patchEntry({ description: cleanActivityDescription(props.entry.description) }, true)
}

function handleMarkReviewed() {
  patchEntry({ needsReview: false }, true)
}
</script>

<template>
  <USlideover
    :open="open"
    :title="headingDate"
    :description="entry?.note || 'Edit accomplishments, times, and remarks.'"
    :ui="{ content: 'max-w-lg w-full' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div v-if="entry" class="space-y-5">
        <!-- Autosave & Review Banner -->
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-elevated/60 px-3.5 py-2.5 text-xs">
          <span class="inline-flex items-center gap-1.5 font-medium text-primary">
            <UIcon name="i-lucide-cloud-check" class="size-4" />
            {{ autosaveLabel }}
          </span>
          <div class="flex items-center gap-2">
            <UButton
              v-if="entry.needsReview && !entry.isMissing"
              color="warning"
              variant="soft"
              size="xs"
              icon="i-lucide-check"
              @click="handleMarkReviewed"
            >
              Mark reviewed
            </UButton>
            <UButton
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-undo-2"
              :disabled="!canUndo"
              @click="emit('undo')"
            >
              Undo
            </UButton>
          </div>
        </div>

        <!-- Day Type Selector -->
        <UFormField label="Day type">
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="opt in dayTypeOptions"
              :key="opt.value"
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :class="
                (entry.dayType ?? 'work') === opt.value
                  ? 'border-primary bg-primary text-inverted shadow-xs'
                  : 'border-default bg-default text-default hover:bg-elevated'
              "
              @click="selectDayType(opt.value)"
            >
              <UIcon :name="opt.icon" class="size-3.5" />
              {{ opt.label }}
            </button>
          </div>
        </UFormField>

        <!-- Date -->
        <UFormField label="Date">
          <UInput
            type="date"
            class="w-full"
            :model-value="entry.date"
            @focus="pendingUndoForFocus = true"
            @update:model-value="patchEntry({ date: String($event ?? '') })"
          />
        </UFormField>

        <!-- Description -->
        <UFormField
          label="Description"
          :description="
            (entry.dayType ?? 'work') === 'work'
              ? 'Tidy bullet lines keep your WAR easy to scan.'
              : 'Optional note — hours are excluded from total.'
          "
        >
          <template #hint>
            <UButton
              v-if="entry.description.trim()"
              color="primary"
              variant="link"
              size="xs"
              icon="i-lucide-sparkles"
              @click="handleCleanBullets"
            >
              Tidy bullets
            </UButton>
          </template>
          <UTextarea
            :rows="8"
            class="w-full"
            :placeholder="
              entry.dayType === 'holiday' || entry.dayType === 'leave'
                ? 'Optional holiday/leave note…'
                : 'Add accomplished tasks (one per line)…'
            "
            :model-value="entry.description"
            @focus="pendingUndoForFocus = true"
            @update:model-value="patchEntry({ description: String($event ?? '') })"
          />
        </UFormField>

        <!-- Times & Hours -->
        <div class="grid grid-cols-3 gap-3">
          <UFormField label="Start time">
            <UInput
              placeholder="08:00"
              class="w-full"
              :model-value="entry.startTime"
              @focus="pendingUndoForFocus = true"
              @update:model-value="patchEntry({ startTime: String($event ?? '') })"
            />
          </UFormField>
          <UFormField label="End time">
            <UInput
              placeholder="17:00"
              class="w-full"
              :model-value="entry.endTime"
              @focus="pendingUndoForFocus = true"
              @update:model-value="patchEntry({ endTime: String($event ?? '') })"
            />
          </UFormField>
          <UFormField label="Hours">
            <UInput
              type="number"
              step="0.5"
              min="0"
              placeholder="—"
              class="w-full"
              :model-value="entry.duration === null ? '' : entry.duration"
              @focus="pendingUndoForFocus = true"
              @update:model-value="updateDuration(String($event ?? ''))"
            />
          </UFormField>
        </div>

        <p v-if="(entry.dayType ?? 'work') === 'work'" class="text-xs text-muted">
          Tip: Changing start/end times automatically recalculates hours (deducting a 1-hour lunch break for shifts of 6+ hours).
        </p>

        <!-- Remarks -->
        <UFormField label="Remarks">
          <UInput
            placeholder="Optional remarks (e.g. WFH, Holiday, Half-day)"
            class="w-full"
            :model-value="entry.remarks"
            @focus="pendingUndoForFocus = true"
            @update:model-value="patchEntry({ remarks: String($event ?? '') })"
          />
        </UFormField>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between gap-2">
        <UButton
          color="error"
          variant="ghost"
          size="sm"
          icon="i-lucide-trash-2"
          @click="emit('remove', index)"
        >
          Remove day
        </UButton>
        <UButton
          color="primary"
          size="sm"
          icon="i-lucide-check"
          @click="emit('update:open', false)"
        >
          Done
        </UButton>
      </div>
    </template>
  </USlideover>
</template>
