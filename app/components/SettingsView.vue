<script setup lang="ts">
const props = defineProps<{
  sheetUrl: string
  sheetName: string
  fullName: string
  position: string
  availableNames: string[]
  loadingNames: boolean
  isDark: boolean
}>()

const emit = defineEmits<{
  'update:sheetUrl': [value: string]
  'update:sheetName': [value: string]
  'update:fullName': [value: string]
  'update:position': [value: string]
  loadNames: []
  toggleTheme: []
  rerunSetup: []
  saved: []
}>()
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-5">
    <div>
      <h2 class="text-2xl font-bold tracking-tight text-highlighted">Settings</h2>
      <p class="text-sm text-muted">
        All preferences stay in your browser — nothing is stored on a server.
      </p>
    </div>

    <UCard class="app-card border shadow-xs">
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-user-cog" class="size-5 text-primary" />
          <h3 class="text-base font-semibold text-highlighted">Saved details</h3>
        </div>
      </template>

      <div class="space-y-4">
        <UFormField
          label="Google Sheet link"
          description="Only https://docs.google.com/spreadsheets/d/ links are accepted."
        >
          <div class="flex flex-col gap-2 sm:flex-row">
            <UInput
              id="settings-url"
              type="url"
              icon="i-lucide-link"
              class="flex-1"
              placeholder="https://docs.google.com/spreadsheets/d/..."
              :model-value="sheetUrl"
              @update:model-value="emit('update:sheetUrl', String($event ?? ''))"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-users"
              :loading="loadingNames"
              :disabled="!sheetUrl.trim()"
              @click="emit('loadNames')"
            >
              Load names
            </UButton>
          </div>
        </UFormField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Name in sheet">
            <SearchableNameSelect
              id="settings-sheet-name"
              :model-value="sheetName"
              :names="availableNames"
              :loading="loadingNames"
              placeholder="e.g. Ashly"
              @update:model-value="emit('update:sheetName', $event)"
            />
          </UFormField>

          <UFormField label="Full name">
            <UInput
              id="settings-full-name"
              icon="i-lucide-id-card"
              class="w-full"
              :model-value="fullName"
              @update:model-value="emit('update:fullName', String($event ?? ''))"
            />
          </UFormField>

          <UFormField label="Position">
            <UInput
              id="settings-position"
              icon="i-lucide-briefcase"
              class="w-full"
              :model-value="position"
              @update:model-value="emit('update:position', String($event ?? ''))"
            />
          </UFormField>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-compass"
            @click="emit('rerunSetup')"
          >
            Re-run 3-step setup
          </UButton>
          <UButton
            color="primary"
            size="sm"
            icon="i-lucide-check"
            @click="emit('saved')"
          >
            Save changes
          </UButton>
        </div>
      </div>
    </UCard>

    <UCard class="app-card border shadow-xs">
      <div class="flex items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UIcon :name="isDark ? 'i-lucide-moon' : 'i-lucide-sun'" class="size-5" />
          </div>
          <div>
            <h3 class="text-sm font-semibold text-highlighted">Appearance</h3>
            <p class="text-xs text-muted">
              Currently using {{ isDark ? 'Dark mode' : 'Light mode' }}
            </p>
          </div>
        </div>

        <UButton
          color="neutral"
          variant="outline"
          :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
          @click="emit('toggleTheme')"
        >
          Switch to {{ isDark ? 'light' : 'dark' }}
        </UButton>
      </div>
    </UCard>

    <UCard class="app-card border shadow-xs">
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-keyboard" class="size-5 text-primary" />
          <h3 class="text-base font-semibold text-highlighted">Keyboard shortcuts</h3>
        </div>
      </template>

      <div class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div class="flex items-center justify-between rounded-xl bg-elevated/50 px-3.5 py-2.5">
          <span class="text-muted">Open command menu</span>
          <span class="inline-flex items-center gap-1"><UKbd value="meta" /><UKbd value="k" /></span>
        </div>
        <div class="flex items-center justify-between rounded-xl bg-elevated/50 px-3.5 py-2.5">
          <span class="text-muted">Generate / download</span>
          <span class="inline-flex items-center gap-1"><UKbd value="meta" /><UKbd value="enter" /></span>
        </div>
      </div>
    </UCard>
  </div>
</template>
