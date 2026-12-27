<script setup lang="ts">
import { computed } from 'vue'

export type AppView = 'dashboard' | 'week' | 'preview' | 'history' | 'settings' | 'success' | 'setup'

const props = defineProps<{
  open: boolean
  hasPreview: boolean
  canUndo: boolean
  isDark: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  navigate: [view: AppView]
  generate: []
  cleanBullets: []
  undo: []
  toggleTheme: []
  openSetup: []
}>()

const groups = computed(() => [
  {
    id: 'navigate',
    label: 'Go to screen',
    items: [
      {
        label: 'Dashboard',
        description: 'Greeting, week picker & quick generate',
        icon: 'i-lucide-home',
        onSelect: () => {
          emit('navigate', 'dashboard')
          emit('update:open', false)
        }
      },
      {
        label: 'Week view (Mon–Fri)',
        description: 'Day status cards & progress ring',
        icon: 'i-lucide-calendar-days',
        onSelect: () => {
          emit('navigate', 'week')
          emit('update:open', false)
        }
      },
      {
        label: 'Excel-style preview',
        description: 'A–F grid & WAR tab preview',
        icon: 'i-lucide-grid-3x3',
        disabled: !props.hasPreview,
        onSelect: () => {
          emit('navigate', 'preview')
          emit('update:open', false)
        }
      },
      {
        label: 'Report history',
        description: 'Search & re-download past reports',
        icon: 'i-lucide-history',
        onSelect: () => {
          emit('navigate', 'history')
          emit('update:open', false)
        }
      },
      {
        label: 'Settings',
        description: 'Saved details & appearance',
        icon: 'i-lucide-settings',
        onSelect: () => {
          emit('navigate', 'settings')
          emit('update:open', false)
        }
      }
    ]
  },
  {
    id: 'actions',
    label: 'Quick actions',
    items: [
      {
        label: 'Generate / Download report',
        icon: 'i-lucide-file-down',
        kbds: ['meta', 'enter'],
        onSelect: () => {
          emit('generate')
          emit('update:open', false)
        }
      },
      {
        label: 'Tidy all bullet lines',
        icon: 'i-lucide-sparkles',
        disabled: !props.hasPreview,
        onSelect: () => {
          emit('cleanBullets')
          emit('update:open', false)
        }
      },
      {
        label: 'Undo last edit',
        icon: 'i-lucide-undo-2',
        disabled: !props.canUndo,
        onSelect: () => {
          emit('undo')
          emit('update:open', false)
        }
      },
      {
        label: props.isDark ? 'Switch to light mode' : 'Switch to dark mode',
        icon: props.isDark ? 'i-lucide-sun' : 'i-lucide-moon',
        onSelect: () => {
          emit('toggleTheme')
          emit('update:open', false)
        }
      },
      {
        label: 'Re-run 3-step setup',
        icon: 'i-lucide-compass',
        onSelect: () => {
          emit('openSetup')
          emit('update:open', false)
        }
      }
    ]
  }
])
</script>

<template>
  <UModal
    :open="open"
    title="Command menu"
    description="Jump between screens or run a quick action."
    :ui="{
      content: 'mx-3 sm:mx-auto sm:max-w-lg overflow-hidden rounded-2xl p-0 shadow-2xl ring-1 ring-default'
    }"
    @update:open="emit('update:open', $event)"
  >
    <template #content>
      <div class="flex flex-col">
        <UCommandPalette
          :groups="groups"
          placeholder="Search screens or actions…"
          close
          class="max-h-[65vh] sm:max-h-[400px]"
          @update:open="emit('update:open', $event)"
        />
        <div class="hidden items-center justify-between border-t border-default bg-elevated/60 px-4 py-2 text-[11px] text-muted sm:flex">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1"><UKbd value="arrowup" /><UKbd value="arrowdown" /> Navigate</span>
            <span class="inline-flex items-center gap-1"><UKbd value="enter" /> Select</span>
          </div>
          <span class="inline-flex items-center gap-1"><UKbd value="escape" /> Close</span>
        </div>
      </div>
    </template>
  </UModal>
</template>
