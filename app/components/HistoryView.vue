<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WarHistoryRecord } from '../composables/useWarHistory'

const props = defineProps<{
  records: WarHistoryRecord[]
  downloadingId: string | null
}>()

const emit = defineEmits<{
  open: [record: WarHistoryRecord]
  download: [record: WarHistoryRecord]
  remove: [id: string]
  clear: []
  goDashboard: []
}>()

const searchQuery = ref('')

const filteredRecords = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return props.records
  return props.records.filter((record) => {
    if (record.filename.toLowerCase().includes(q)) return true
    if (record.periodCovered.toLowerCase().includes(q)) return true
    if (record.fullName.toLowerCase().includes(q)) return true
    if (record.position.toLowerCase().includes(q)) return true
    return record.entries.some(
      (e) =>
        e.description.toLowerCase().includes(q) ||
        e.remarks.toLowerCase().includes(q)
    )
  })
})

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 class="text-2xl font-bold tracking-tight text-highlighted">Report history</h2>
        <p class="text-sm text-muted">
          Saved in this browser only — reopen to tweak or re-download any past report.
        </p>
      </div>

      <UButton
        v-if="records.length > 0"
        color="error"
        variant="ghost"
        size="sm"
        icon="i-lucide-trash-2"
        @click="emit('clear')"
      >
        Clear all
      </UButton>
    </div>

    <UInput
      v-if="records.length > 0"
      v-model="searchQuery"
      size="lg"
      icon="i-lucide-search"
      placeholder="Search by filename, week, name, or task keyword…"
      class="w-full"
    />

    <UCard v-if="records.length === 0" class="app-card border shadow-xs">
      <div class="flex flex-col items-center justify-center py-10 text-center">
        <div class="mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <UIcon name="i-lucide-folder-open" class="size-7" />
        </div>
        <h3 class="text-lg font-semibold text-highlighted">No saved reports yet</h3>
        <p class="mt-1 max-w-sm text-sm text-muted">
          Once you download a WAR, we’ll keep a copy right here so you can reopen or re-download it anytime.
        </p>
        <UButton
          color="primary"
          size="md"
          icon="i-lucide-arrow-left"
          class="mt-5"
          @click="emit('goDashboard')"
        >
          Back to dashboard
        </UButton>
      </div>
    </UCard>

    <UCard v-else-if="filteredRecords.length === 0" class="app-card border shadow-xs">
      <div class="py-8 text-center">
        <UIcon name="i-lucide-search-x" class="mx-auto mb-2 size-8 text-muted" />
        <p class="text-sm font-medium text-highlighted">No reports match “{{ searchQuery }}”</p>
        <UButton color="neutral" variant="link" size="xs" class="mt-1" @click="searchQuery = ''">
          Clear search
        </UButton>
      </div>
    </UCard>

    <div v-else class="space-y-3">
      <UCard
        v-for="record in filteredRecords"
        :key="record.id"
        class="app-card border shadow-xs transition-colors hover:border-primary/40"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <UIcon name="i-lucide-file-spreadsheet" class="size-4 shrink-0 text-primary" />
              <span class="truncate font-mono text-sm font-semibold text-highlighted">
                {{ record.filename }}
              </span>
              <UBadge color="primary" variant="subtle" size="xs">
                {{ record.totalHours.toFixed(2) }} hrs
              </UBadge>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
              <span class="font-medium text-default">{{ record.periodCovered }}</span>
              <span>{{ record.fullName }} · {{ record.position }}</span>
              <span>Saved {{ formatDate(record.savedAt) }}</span>
            </div>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-folder-input"
              @click="emit('open', record)"
            >
              Open
            </UButton>
            <UButton
              color="primary"
              variant="soft"
              size="sm"
              icon="i-lucide-download"
              :loading="downloadingId === record.id"
              @click="emit('download', record)"
            >
              Re-download
            </UButton>
            <UButton
              color="error"
              variant="ghost"
              size="sm"
              icon="i-lucide-x"
              aria-label="Remove from history"
              @click="emit('remove', record.id)"
            />
          </div>
        </div>
      </UCard>
    </div>
  </div>
</template>
