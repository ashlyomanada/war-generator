<script setup lang="ts">
import { computed, ref } from "vue";
import type { AvailableWeekSummary } from "../../shared/types/war";
import { MONTH_NAMES, getWeeksForMonth } from "../../shared/utils/week";

const props = defineProps<{
  sheetUrl: string;
  sheetName: string;
  fullName: string;
  position: string;
  month: number;
  year: number;
  weekNumber: number;
  weekOverride: string;
  availableNames: string[];
  availableWeeks: AvailableWeekSummary[];
  loadingNames: boolean;
  loadingWeeks: boolean;
  loading: boolean;
  showUploadHighlight: boolean;
  uploadedFileName: string;
}>();

const emit = defineEmits<{
  "update:sheetUrl": [value: string];
  "update:sheetName": [value: string];
  "update:fullName": [value: string];
  "update:position": [value: string];
  "update:month": [value: number];
  "update:year": [value: number];
  "update:weekNumber": [value: number];
  "update:weekOverride": [value: string];
  loadNames: [];
  loadWeeks: [];
  selectWeek: [week: AvailableWeekSummary];
  selectName: [name: string];
  submit: [];
  uploadFile: [file: File];
}>();

const fileInputRef = ref<HTMLInputElement | null>(null);

const monthItems = computed(() =>
  MONTH_NAMES.map((name, idx) => ({ label: name, value: idx + 1 }))
);

const yearItems = computed(() => {
  const current = new Date().getFullYear();
  const years = new Set<number>([props.year]);
  for (let y = current - 2; y <= current + 2; y++) years.add(y);
  return Array.from(years)
    .sort((a, b) => a - b)
    .map((y) => ({ label: String(y), value: y }));
});

const weekItems = computed(() => {
  try {
    return getWeeksForMonth(props.year, props.month).map((w) => ({
      label: w.label,
      value: w.weekNumber,
    }));
  } catch {
    return [];
  }
});

const availableWeekItems = computed(() =>
  props.availableWeeks.map((w) => ({
    label: `${w.label} — ${w.entryCount} ${
      w.entryCount === 1 ? "entry" : "entries"
    }`,
    value: w.monday,
  }))
);

const selectedWeekKey = computed(() => {
  const match = props.availableWeeks.find(
    (w) =>
      w.year === props.year &&
      w.month === props.month &&
      w.weekNumber === props.weekNumber
  );
  return match?.monday ?? undefined;
});

function onAvailableWeekChange(monday: string) {
  const found = props.availableWeeks.find((w) => w.monday === monday);
  if (found) emit("selectWeek", found);
}

function onMonthChange(value: number) {
  emit("update:month", value);
  const nextWeeks = getWeeksForMonth(props.year, value);
  if (props.weekNumber > nextWeeks.length) {
    emit("update:weekNumber", 1);
  }
}

function onYearChange(value: number) {
  emit("update:year", value);
  const nextWeeks = getWeeksForMonth(value, props.month);
  if (props.weekNumber > nextWeeks.length) {
    emit("update:weekNumber", 1);
  }
}

function triggerFilePicker() {
  fileInputRef.value?.click();
}

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  emit("uploadFile", file);
  input.value = "";
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-settings-2" class="size-5 text-primary" />
          <h2 class="text-base font-semibold text-highlighted">Report Setup</h2>
        </div>
        <UBadge
          v-if="uploadedFileName"
          color="info"
          variant="subtle"
          icon="i-lucide-file-spreadsheet"
        >
          Using {{ uploadedFileName }}
        </UBadge>
      </div>
    </template>

    <form class="space-y-5" @submit.prevent="emit('submit')">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-12">
        <!-- Google Sheet Link -->
        <UFormField
          label="Google Sheet Link"
          description="Only https://docs.google.com/spreadsheets/d/... links are accepted."
          class="md:col-span-12"
        >
          <div class="flex flex-col gap-2 sm:flex-row">
            <UInput
              id="sheet-url"
              type="url"
              icon="i-lucide-link"
              placeholder="https://docs.google.com/spreadsheets/d/..."
              class="flex-1"
              :model-value="sheetUrl"
              @update:model-value="
                emit('update:sheetUrl', String($event ?? ''))
              "
            />
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              icon="i-lucide-users"
              :loading="loadingNames"
              :disabled="loading || !sheetUrl.trim()"
              @click="emit('loadNames')"
            >
              {{ loadingNames ? "Scanning…" : "Load Names" }}
            </UButton>
          </div>
        </UFormField>

        <!-- Name in Sheet (searchable dropdown) -->
        <UFormField
          label="Name in Sheet"
          :description="
            availableNames.length > 0
              ? `${availableNames.length} unique names from Column A (remembered).`
              : 'Load names from the sheet or type yours.'
          "
          required
          class="md:col-span-4"
        >
          <SearchableNameSelect
            id="sheet-name"
            :model-value="sheetName"
            :names="availableNames"
            :loading="loadingNames"
            placeholder="e.g. Juan"
            @update:model-value="emit('update:sheetName', $event)"
            @select="emit('selectName', $event)"
          />
        </UFormField>

        <!-- Full Name -->
        <UFormField label="Full Name" required class="md:col-span-4">
          <UInput
            id="full-name"
            icon="i-lucide-id-card"
            placeholder="e.g. Juan Dela Cruz"
            class="w-full"
            required
            :model-value="fullName"
            @update:model-value="emit('update:fullName', String($event ?? ''))"
          />
        </UFormField>

        <!-- Position -->
        <UFormField label="Position" required class="md:col-span-4">
          <UInput
            id="position"
            icon="i-lucide-briefcase"
            placeholder="e.g. Developer"
            class="w-full"
            required
            :model-value="position"
            @update:model-value="emit('update:position', String($event ?? ''))"
          />
        </UFormField>

        <!-- Sheet Week Picker -->
        <div v-if="availableWeeks.length > 0" class="md:col-span-12">
          <UFormField
            label="Week from Sheet"
            description="Defaults to the latest week that has your entries."
          >
            <div class="flex flex-col gap-2 sm:flex-row">
              <USelect
                id="available-week"
                :items="availableWeekItems"
                :model-value="selectedWeekKey"
                placeholder="Select a week from the sheet…"
                class="flex-1"
                @update:model-value="onAvailableWeekChange(String($event))"
              />
              <UButton
                type="button"
                color="neutral"
                variant="outline"
                icon="i-lucide-refresh-cw"
                :loading="loadingWeeks"
                :disabled="loading || !sheetName.trim()"
                @click="emit('loadWeeks')"
              >
                Refresh Weeks
              </UButton>
            </div>
          </UFormField>
        </div>

        <!-- Month / Year / Week / Override -->
        <UFormField label="Month" class="md:col-span-3">
          <USelect
            id="month"
            :items="monthItems"
            :model-value="month"
            class="w-full"
            @update:model-value="onMonthChange(Number($event))"
          />
        </UFormField>

        <UFormField label="Year" class="md:col-span-2">
          <USelect
            id="year"
            :items="yearItems"
            :model-value="year"
            class="w-full"
            @update:model-value="onYearChange(Number($event))"
          />
        </UFormField>

        <UFormField
          label="Week (not remembered)"
          description="Week 1 contains the month's first Monday."
          class="md:col-span-4"
        >
          <USelect
            id="week"
            :items="weekItems"
            :model-value="weekNumber"
            class="w-full"
            @update:model-value="emit('update:weekNumber', Number($event))"
          />
        </UFormField>

        <UFormField
          label="Override Week #"
          description="Optional filename WEEK_N override."
          class="md:col-span-3"
        >
          <UInput
            id="week-override"
            type="number"
            min="1"
            max="53"
            :placeholder="`Auto (${weekNumber})`"
            class="w-full"
            :model-value="weekOverride"
            @update:model-value="
              emit('update:weekOverride', String($event ?? ''))
            "
          />
        </UFormField>
      </div>

      <div
        class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4"
      >
        <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
          <UIcon name="i-lucide-save" class="size-3.5" />
          <span
            >Sheet link, name, full name, position & month are saved (week is
            not).</span
          >
          <UButton
            v-if="
              availableWeeks.length === 0 &&
              sheetName.trim() &&
              (sheetUrl.trim() || uploadedFileName)
            "
            type="button"
            color="primary"
            variant="link"
            size="xs"
            :loading="loadingWeeks"
            @click="emit('loadWeeks')"
          >
            Find latest week with my entries
          </UButton>
        </div>

        <UButton
          type="submit"
          color="primary"
          size="md"
          icon="i-lucide-table-properties"
          :loading="loading"
        >
          {{ loading ? "Reading Sheet…" : "Load Preview" }}
        </UButton>
      </div>
    </form>

    <!-- .xlsx Fallback -->
    <div
      class="mt-5 flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center"
      :class="
        showUploadHighlight
          ? 'border-warning bg-warning/10'
          : 'border-accented bg-elevated/50'
      "
    >
      <div class="flex items-start gap-2.5 text-sm">
        <UIcon
          :name="
            showUploadHighlight ? 'i-lucide-alert-triangle' : 'i-lucide-upload'
          "
          class="mt-0.5 size-4 shrink-0"
          :class="showUploadHighlight ? 'text-warning' : 'text-muted'"
        />
        <div>
          <p class="font-medium text-highlighted">
            {{
              showUploadHighlight
                ? "Access denied — upload fallback"
                : "Have a downloaded .xlsx file?"
            }}
          </p>
          <p class="text-xs text-muted">
            If Google Sheets denies access or requires sign-in, download it as
            <code>.xlsx</code> and upload it here.
          </p>
        </div>
      </div>

      <div>
        <input
          ref="fileInputRef"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          class="hidden"
          @change="onFileSelected"
        />
        <UButton
          type="button"
          :color="showUploadHighlight ? 'warning' : 'neutral'"
          variant="outline"
          size="sm"
          icon="i-lucide-file-up"
          :disabled="loading"
          @click="triggerFilePicker"
        >
          Upload .xlsx
        </UButton>
      </div>
    </div>
  </UCard>
</template>
