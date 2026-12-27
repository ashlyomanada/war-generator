<script setup lang="ts">
import { computed } from 'vue'
import type { WarEntry } from '../../shared/types/war'

const props = defineProps<{
  fullName: string
  position: string
  periodCovered: string
  entries: WarEntry[]
  customFilename: string
  defaultFilename: string
  exporting: boolean
}>()

const emit = defineEmits<{
  'update:customFilename': [value: string]
  resetFilename: []
  editDay: [index: number]
  backToWeek: []
  export: []
}>()

const totalHours = computed(() =>
  Math.round(
    props.entries.reduce(
      (sum, entry) =>
        sum + (typeof entry.duration === 'number' && Number.isFinite(entry.duration) ? entry.duration : 0),
      0
    ) * 100
  ) / 100
)

function formatExcelDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  return `${Number(m[2])}/${Number(m[3])}/${m[1]}`
}

function formatExcelTime(timeStr: string): string {
  const t = timeStr.trim()
  if (!t) return ''
  return /^\d{1,2}:\d{2}$/.test(t) ? `${t}:00` : t
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 class="text-xl font-bold text-highlighted">Excel preview</h2>
        <p class="text-sm text-muted">
          Mirrors your exported <code>templates/war-template.xlsx</code> layout. Click any row to edit.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-arrow-left"
          @click="emit('backToWeek')"
        >
          Back to week
        </UButton>
        <UButton
          color="primary"
          size="md"
          icon="i-lucide-download"
          :loading="exporting"
          :disabled="entries.length === 0"
          @click="emit('export')"
        >
          Download .xlsx
        </UButton>
      </div>
    </div>

    <!-- Rename download file bar -->
    <UCard class="app-card border shadow-xs">
      <UFormField
        label="Download filename"
        description="Leave as default or rename your exported .xlsx file."
      >
        <div class="flex flex-col gap-2 sm:flex-row">
          <UInput
            id="preview-filename"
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
    </UCard>

    <!-- Authentic Spreadsheet Grid Container -->
    <div class="overflow-hidden rounded-2xl border border-default bg-white shadow-xs">
      <div class="overflow-x-auto">
        <table class="excel-grid-table min-w-[780px]">
          <thead>
            <tr>
              <th class="excel-col-header w-10" aria-label="Row number"></th>
              <th class="excel-col-header w-28">A</th>
              <th class="excel-col-header min-w-[340px]">B</th>
              <th class="excel-col-header w-24">C</th>
              <th class="excel-col-header w-24">D</th>
              <th class="excel-col-header w-24">E</th>
              <th class="excel-col-header w-40">F</th>
            </tr>
          </thead>
          <tbody>
            <!-- Row 1: Name -->
            <tr>
              <td class="excel-row-num">1</td>
              <td class="font-semibold">Name:</td>
              <td colspan="4">{{ fullName || '' }}</td>
              <td></td>
            </tr>
            <!-- Row 2: Position -->
            <tr>
              <td class="excel-row-num">2</td>
              <td class="font-semibold">Position:</td>
              <td colspan="4">{{ position || '' }}</td>
              <td></td>
            </tr>
            <!-- Row 3: Period Covered -->
            <tr>
              <td class="excel-row-num">3</td>
              <td class="font-semibold">Period Covered:</td>
              <td colspan="4">{{ periodCovered || '' }}</td>
              <td></td>
            </tr>
            <!-- Row 4: Title -->
            <tr>
              <td class="excel-row-num">4</td>
              <td colspan="6" class="bg-neutral-200 py-2 text-center text-sm font-bold tracking-wide text-neutral-900">
                WEEKLY ACCOMPLISHMENT REPORT
              </td>
            </tr>
            <!-- Row 5: Headers -->
            <tr class="bg-neutral-100 text-center text-xs font-semibold">
              <td class="excel-row-num">5</td>
              <td>Start Date</td>
              <td>Description</td>
              <td>Start Time</td>
              <td>End Time</td>
              <td>Duration (h)</td>
              <td>Remarks</td>
            </tr>

            <!-- Data rows starting at row 6 -->
            <tr
              v-for="(entry, index) in entries"
              :key="`grid-${index}-${entry.date}`"
              class="cursor-pointer transition-colors hover:bg-emerald-50/70"
              @click="emit('editDay', index)"
            >
              <td class="excel-row-num">{{ 6 + index }}</td>
              <td class="text-center align-middle whitespace-nowrap">
                {{ formatExcelDate(entry.date) }}
              </td>
              <td class="whitespace-pre-line align-middle leading-snug">
                {{ entry.description || '' }}
              </td>
              <td class="text-center align-middle whitespace-nowrap">
                {{ formatExcelTime(entry.startTime) }}
              </td>
              <td class="text-center align-middle whitespace-nowrap">
                {{ formatExcelTime(entry.endTime) }}
              </td>
              <td class="text-center align-middle whitespace-nowrap">
                {{ entry.duration !== null ? `${entry.duration}hrs` : '' }}
              </td>
              <td class="align-middle">
                {{ entry.remarks || '' }}
              </td>
            </tr>

            <!-- Empty rows indicator up to row 63 -->
            <tr v-if="entries.length < 58">
              <td class="excel-row-num">⋯</td>
              <td colspan="6" class="py-1.5 text-center text-[11px] italic text-neutral-400">
                Blank template rows {{ 6 + entries.length }}–63 cleared before export (E6:E53 included in SUM)
              </td>
            </tr>

            <!-- Row 64: Overall Total -->
            <tr>
              <td class="excel-row-num">64</td>
              <td></td>
              <td></td>
              <td></td>
              <td class="excel-total-cell text-right whitespace-nowrap">Overall Total:</td>
              <td class="excel-total-cell text-center whitespace-nowrap">
                {{ totalHours.toFixed(2) }}
              </td>
              <td class="text-[11px] text-neutral-500">
                =SUM(E6:E53)
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Bottom Excel Sheet Tab Bar -->
      <div class="flex items-center gap-2 border-t border-neutral-300 bg-neutral-100 px-3 py-1.5">
        <div class="flex items-center gap-1 text-neutral-400">
          <UIcon name="i-lucide-chevron-left" class="size-3.5" />
          <UIcon name="i-lucide-chevron-right" class="size-3.5" />
        </div>
        <div class="rounded-t border border-b-2 border-neutral-300 border-b-primary bg-white px-4 py-1 text-xs font-semibold text-primary shadow-2xs">
          WAR
        </div>
        <span class="ml-auto text-[11px] text-neutral-500">
          Read-only preview · Template styling unchanged
        </span>
      </div>
    </div>
  </div>
</template>
