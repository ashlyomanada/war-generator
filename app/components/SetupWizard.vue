<script setup lang="ts">
import { computed, ref } from 'vue'
import type { StepperItem } from '@nuxt/ui'

const props = defineProps<{
  sheetUrl: string
  sheetName: string
  fullName: string
  position: string
  availableNames: string[]
  loadingNames: boolean
  uploadedFileName: string
  errorMessage: string
  showUploadHighlight: boolean
}>()

const emit = defineEmits<{
  'update:sheetUrl': [value: string]
  'update:sheetName': [value: string]
  'update:fullName': [value: string]
  'update:position': [value: string]
  loadNames: []
  uploadFile: [file: File]
  complete: []
}>()

const currentStep = ref(0)
const fileInputRef = ref<HTMLInputElement | null>(null)

const stepperItems = computed<StepperItem[]>(() => [
  {
    title: 'Connect sheet',
    description: 'Link or upload .xlsx',
    icon: 'i-lucide-link'
  },
  {
    title: 'Pick your name',
    description: 'From Column A',
    icon: 'i-lucide-user-search'
  },
  {
    title: 'Your details',
    description: 'For the WAR header',
    icon: 'i-lucide-id-card'
  }
])

const canProceedStep0 = computed(() =>
  Boolean(props.sheetUrl.trim() || props.uploadedFileName)
)
const canProceedStep1 = computed(() => Boolean(props.sheetName.trim()))
const canFinish = computed(() =>
  Boolean(props.sheetName.trim() && props.fullName.trim() && props.position.trim())
)

async function handleStep0Next() {
  if (props.sheetUrl.trim() && props.availableNames.length === 0 && !props.uploadedFileName) {
    emit('loadNames')
  }
  currentStep.value = 1
}

function triggerFilePicker() {
  fileInputRef.value?.click()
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
  <div class="mx-auto max-w-2xl space-y-6">
    <div class="text-center">
      <UBadge color="primary" variant="subtle" size="md" class="mb-3">
        Quick 3-step setup
      </UBadge>
      <h2 class="text-3xl font-bold tracking-tight text-highlighted sm:text-4xl">
        Let’s get your week ready
      </h2>
      <p class="mt-2 text-base text-muted">
        Set this up once — we’ll remember your details in this browser.
      </p>
    </div>

    <UCard class="app-card border shadow-xs">
      <div class="space-y-7 p-1 sm:p-2">
        <UStepper v-model="currentStep" :items="stepperItems" class="w-full" />

        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-alert-circle"
          title="Let’s fix that"
          :description="errorMessage"
        />

        <!-- Step 1: Paste Google Sheet link or upload .xlsx -->
        <div v-if="currentStep === 0" class="space-y-5">
          <div>
            <h3 class="text-lg font-semibold text-highlighted">
              1. Paste your Google Sheet link
            </h3>
            <p class="mt-1 text-sm text-muted">
              We only read your own row from Column A — your teammates’ rows stay private.
            </p>
          </div>

          <UFormField
            label="Google Sheet link"
            description="Must start with https://docs.google.com/spreadsheets/d/"
          >
            <UInput
              id="setup-sheet-url"
              type="url"
              size="lg"
              icon="i-lucide-link"
              placeholder="https://docs.google.com/spreadsheets/d/..."
              class="w-full"
              :model-value="sheetUrl"
              @update:model-value="emit('update:sheetUrl', String($event ?? ''))"
            />
          </UFormField>

          <div
            class="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center"
            :class="showUploadHighlight ? 'border-warning bg-warning/10' : 'border-accented bg-elevated/40'"
          >
            <div class="space-y-0.5 text-sm">
              <p class="font-medium text-highlighted">
                {{ uploadedFileName ? `Selected: ${uploadedFileName}` : 'Or upload a downloaded .xlsx file' }}
              </p>
              <p class="text-xs text-muted">
                Helpful if Google Sheets says access is denied.
              </p>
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
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-file-up"
                @click="triggerFilePicker"
              >
                Upload .xlsx
              </UButton>
            </div>
          </div>

          <div class="flex justify-end pt-2">
            <UButton
              color="primary"
              size="lg"
              trailing-icon="i-lucide-arrow-right"
              :disabled="!canProceedStep0"
              :loading="loadingNames"
              @click="handleStep0Next"
            >
              Continue
            </UButton>
          </div>
        </div>

        <!-- Step 2: Select name from Column A dropdown -->
        <div v-else-if="currentStep === 1" class="space-y-5">
          <div>
            <h3 class="text-lg font-semibold text-highlighted">
              2. Pick your name in the sheet
            </h3>
            <p class="mt-1 text-sm text-muted">
              Choose the exact name used in Column A so we pull only your accomplishments.
            </p>
          </div>

          <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
            <UFormField
              label="Name in sheet"
              :description="
                availableNames.length > 0
                  ? `${availableNames.length} unique names found across your date tabs.`
                  : 'Click Refresh names to load options, or type your name directly.'
              "
              class="flex-1"
            >
              <SearchableNameSelect
                id="setup-sheet-name"
                :model-value="sheetName"
                :names="availableNames"
                :loading="loadingNames"
                placeholder="Search e.g. Ashly"
                @update:model-value="emit('update:sheetName', $event)"
              />
            </UFormField>

            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-refresh-cw"
              :loading="loadingNames"
              :disabled="!sheetUrl.trim()"
              class="sm:mb-6"
              @click="emit('loadNames')"
            >
              Load names
            </UButton>
          </div>

          <div class="flex items-center justify-between pt-2">
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-arrow-left"
              @click="currentStep = 0"
            >
              Back
            </UButton>
            <UButton
              color="primary"
              size="lg"
              trailing-icon="i-lucide-arrow-right"
              :disabled="!canProceedStep1"
              @click="currentStep = 2"
            >
              Continue
            </UButton>
          </div>
        </div>

        <!-- Step 3: Full name and position -->
        <div v-else class="space-y-5">
          <div>
            <h3 class="text-lg font-semibold text-highlighted">
              3. Add your report header details
            </h3>
            <p class="mt-1 text-sm text-muted">
              These fill cells B1 and B2 and build your default download filename.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UFormField label="Full name" required>
              <UInput
                id="setup-full-name"
                size="lg"
                icon="i-lucide-id-card"
                placeholder="e.g. Ashly Omanada"
                class="w-full"
                :model-value="fullName"
                @update:model-value="emit('update:fullName', String($event ?? ''))"
              />
            </UFormField>

            <UFormField label="Position" required>
              <UInput
                id="setup-position"
                size="lg"
                icon="i-lucide-briefcase"
                placeholder="e.g. Junior Developer"
                class="w-full"
                :model-value="position"
                @update:model-value="emit('update:position', String($event ?? ''))"
              />
            </UFormField>
          </div>

          <div class="flex items-center justify-between pt-2">
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-arrow-left"
              @click="currentStep = 1"
            >
              Back
            </UButton>
            <UButton
              color="primary"
              size="lg"
              icon="i-lucide-sparkles"
              :disabled="!canFinish"
              @click="emit('complete')"
            >
              Save &amp; go to dashboard
            </UButton>
          </div>
        </div>
      </div>
    </UCard>
  </div>
</template>
