<script setup lang="ts">
import type { WarHistoryRecord } from "../composables/useWarHistory";

defineProps<{
  records: WarHistoryRecord[];
  downloadingId: string | null;
}>();

const emit = defineEmits<{
  open: [record: WarHistoryRecord];
  download: [record: WarHistoryRecord];
  remove: [id: string];
  clear: [];
}>();

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-history" class="size-5 text-primary" />
          <h2 class="text-base font-semibold text-highlighted">
            Report History
          </h2>
          <UBadge color="neutral" variant="subtle" size="sm">
            {{ records.length }}
          </UBadge>
        </div>

        <div class="flex items-center gap-2">
          <span class="hidden text-xs text-muted sm:inline"
            >Stored in this browser only</span
          >
          <UButton
            v-if="records.length > 0"
            color="error"
            variant="ghost"
            size="xs"
            icon="i-lucide-trash-2"
            @click="emit('clear')"
          >
            Clear
          </UButton>
        </div>
      </div>
    </template>

    <div
      v-if="records.length === 0"
      class="flex flex-col items-center justify-center py-6 text-center"
    >
      <UIcon name="i-lucide-folder-open" class="mb-2 size-8 text-muted" />
      <p class="text-sm font-medium text-highlighted">No saved reports yet</p>
      <p class="mt-0.5 text-xs text-muted">
        Downloaded reports are saved locally in your browser so you can reopen
        or download them again.
      </p>
    </div>

    <div v-else class="divide-y divide-default">
      <div
        v-for="record in records"
        :key="record.id"
        class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="truncate font-mono text-sm font-semibold text-highlighted"
            >
              {{ record.filename }}
            </span>
            <UBadge color="primary" variant="subtle" size="xs">
              {{ record.totalHours.toFixed(2) }} hrs
            </UBadge>
          </div>
          <div
            class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted"
          >
            <span>{{ record.periodCovered }}</span>
            <span>{{ record.fullName }} · {{ record.position }}</span>
            <span>Saved {{ formatDate(record.savedAt) }}</span>
          </div>
        </div>

        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-folder-input"
            @click="emit('open', record)"
          >
            Open
          </UButton>
          <UButton
            color="primary"
            variant="soft"
            size="xs"
            icon="i-lucide-download"
            :loading="downloadingId === record.id"
            @click="emit('download', record)"
          >
            Download
          </UButton>
          <UButton
            color="error"
            variant="ghost"
            size="xs"
            icon="i-lucide-x"
            aria-label="Remove from history"
            @click="emit('remove', record.id)"
          />
        </div>
      </div>
    </div>
  </UCard>
</template>
