<script setup lang="ts">
import { ref } from 'vue'
import type { AppView } from './CommandMenu.vue'

export interface NavItem {
  view: AppView
  label: string
  shortLabel: string
  description: string
  icon: string
  disabled?: boolean
  badge?: string | number
}

const props = defineProps<{
  currentView: AppView
  navItems: NavItem[]
  setupCompleted: boolean
  isDark: boolean
  fullName: string
  sheetName: string
  position: string
  hasPreview: boolean
  canUndo: boolean
  loadingPreview: boolean
  exporting: boolean
  totalHours: number
  weekNumber: number
  year: number
}>()

const emit = defineEmits<{
  navigate: [view: AppView]
  openCommandMenu: []
  toggleTheme: []
  generate: []
  cleanBullets: []
  undo: []
  openSetup: []
}>()

const mobileMenuOpen = ref(false)

function handleNavClick(item: NavItem) {
  if (item.disabled) return
  emit('navigate', item.view)
  mobileMenuOpen.value = false
}

function handleAction(action: 'generate' | 'clean' | 'undo' | 'theme' | 'setup' | 'command') {
  mobileMenuOpen.value = false
  if (action === 'generate') emit('generate')
  else if (action === 'clean') emit('cleanBullets')
  else if (action === 'undo') emit('undo')
  else if (action === 'theme') emit('toggleTheme')
  else if (action === 'setup') emit('openSetup')
  else if (action === 'command') emit('openCommandMenu')
}

function displayInitials(): string {
  const name = props.fullName.trim() || props.sheetName.trim() || 'W'
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}
</script>

<template>
  <!-- Sleek Single-Row Brand Gradient Header -->
  <header class="brand-hero-gradient sticky top-0 z-40 shadow-sm">
    <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <!-- Brand -->
      <button
        type="button"
        class="flex min-w-0 items-center gap-2.5 rounded-xl py-1 text-left transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        @click="emit('navigate', setupCompleted ? 'dashboard' : 'setup')"
      >
        <AppLogo :size="36" class="text-white" />
        <div class="min-w-0 leading-tight">
          <h1 class="truncate text-base font-bold tracking-tight text-white sm:text-lg">
            WAR Generator
          </h1>
          <p class="hidden truncate text-[11px] font-medium text-white/75 sm:block">
            Your week, wrapped up
          </p>
        </div>
      </button>

      <!-- Desktop Centered Glass Segmented Nav (md+) -->
      <nav
        v-if="setupCompleted"
        aria-label="Primary navigation"
        class="hidden items-center gap-1 rounded-full bg-white/12 p-1 ring-1 ring-white/18 backdrop-blur-sm md:flex"
      >
        <button
          v-for="item in navItems"
          :key="item.view"
          type="button"
          :disabled="item.disabled"
          :aria-current="currentView === item.view ? 'page' : undefined"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          :class="[
            currentView === item.view
              ? 'bg-white text-leaf-800 shadow-sm'
              : item.disabled
                ? 'cursor-not-allowed text-white/40'
                : 'text-white/85 hover:bg-white/15 hover:text-white'
          ]"
          @click="handleNavClick(item)"
        >
          <UIcon :name="item.icon" class="size-3.5" />
          <span>{{ item.label }}</span>
          <span
            v-if="item.badge !== undefined && item.badge !== '' && item.badge !== 0"
            class="ml-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1.5 py-px text-[10px] font-bold leading-4"
            :class="
              currentView === item.view
                ? 'bg-leaf-100 text-leaf-800'
                : 'bg-white/20 text-white'
            "
          >
            {{ item.badge }}
          </span>
        </button>
      </nav>

      <!-- Right Actions -->
      <div class="flex shrink-0 items-center gap-1.5">
        <!-- Command Menu Trigger -->
        <button
          type="button"
          aria-label="Open command menu"
          class="inline-flex h-9 items-center gap-2 rounded-full bg-white/12 px-2.5 text-xs font-medium text-white ring-1 ring-white/18 transition-all duration-150 hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:px-3"
          @click="emit('openCommandMenu')"
        >
          <UIcon name="i-lucide-search" class="size-4" />
          <span class="hidden lg:inline text-white/90">Quick jump</span>
          <span class="hidden items-center gap-0.5 lg:inline-flex">
            <UKbd value="meta" class="bg-white/15 text-white ring-white/25" />
            <UKbd value="k" class="bg-white/15 text-white ring-white/25" />
          </span>
        </button>

        <!-- Theme Toggle -->
        <ClientOnly>
          <button
            type="button"
            :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
            class="inline-flex size-9 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-white/18 transition-all duration-150 hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            @click="emit('toggleTheme')"
          >
            <UIcon :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" class="size-4" />
          </button>
        </ClientOnly>

        <!-- Mobile Menu Button (< md) -->
        <button
          v-if="setupCompleted"
          type="button"
          aria-label="Open navigation menu"
          :aria-expanded="mobileMenuOpen"
          class="inline-flex size-9 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/22 transition-all duration-150 hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 md:hidden"
          @click="mobileMenuOpen = true"
        >
          <UIcon name="i-lucide-menu" class="size-4.5" />
        </button>
      </div>
    </div>
  </header>

  <!-- Modern Mobile Bottom Tab Bar (< md) -->
  <nav
    v-if="setupCompleted"
    aria-label="Mobile navigation"
    class="mobile-nav-dock fixed inset-x-0 bottom-0 z-40 border-t border-default md:hidden"
  >
    <div class="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <button
        v-for="item in navItems"
        :key="`mob-${item.view}`"
        type="button"
        :disabled="item.disabled"
        :aria-current="currentView === item.view ? 'page' : undefined"
        class="relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10.5px] font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :class="[
          currentView === item.view
            ? 'text-primary'
            : item.disabled
              ? 'cursor-not-allowed text-muted/45'
              : 'text-muted active:scale-95 hover:text-highlighted'
        ]"
        @click="handleNavClick(item)"
      >
        <span
          class="relative flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-150"
          :class="currentView === item.view ? 'bg-primary/14' : ''"
        >
          <UIcon :name="item.icon" class="size-[18px]" />
          <span
            v-if="item.badge !== undefined && item.badge !== '' && item.badge !== 0"
            class="absolute -top-0.5 right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold leading-4 text-white"
          >
            {{ item.badge }}
          </span>
        </span>
        <span class="truncate">{{ item.shortLabel }}</span>
      </button>
    </div>
  </nav>

  <!-- Mobile Slide-Over Menu Drawer (< md) -->
  <USlideover
    v-model:open="mobileMenuOpen"
    side="right"
    title="Menu"
    description="Navigate screens or run quick actions."
    :ui="{ content: 'max-w-[320px] w-full' }"
  >
    <template #body>
      <div class="flex h-full flex-col gap-5">
        <!-- Profile Chip -->
        <div class="flex items-center gap-3 rounded-2xl border border-default bg-elevated/60 p-3.5">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-white shadow-xs">
            {{ displayInitials() }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-highlighted">
              {{ fullName || sheetName || 'WAR User' }}
            </p>
            <p class="truncate text-xs text-muted">
              {{ position || `Sheet: ${sheetName || 'Not set'}` }}
            </p>
          </div>
        </div>

        <!-- Primary Screens -->
        <div class="space-y-1.5">
          <p class="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Screens
          </p>
          <button
            v-for="item in navItems"
            :key="`drawer-${item.view}`"
            type="button"
            :disabled="item.disabled"
            class="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="[
              currentView === item.view
                ? 'bg-primary/12 text-primary ring-1 ring-primary/25'
                : item.disabled
                  ? 'cursor-not-allowed opacity-45'
                  : 'text-default hover:bg-elevated'
            ]"
            @click="handleNavClick(item)"
          >
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-lg"
              :class="
                currentView === item.view
                  ? 'bg-primary text-white'
                  : 'bg-elevated text-muted'
              "
            >
              <UIcon :name="item.icon" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold">{{ item.label }}</p>
              <p class="truncate text-[11.5px] text-muted">{{ item.description }}</p>
            </div>
            <UBadge
              v-if="item.badge !== undefined && item.badge !== '' && item.badge !== 0"
              color="primary"
              variant="subtle"
              size="xs"
            >
              {{ item.badge }}
            </UBadge>
            <UIcon
              v-else-if="currentView === item.view"
              name="i-lucide-check"
              class="size-4 shrink-0 text-primary"
            />
          </button>
        </div>

        <!-- Quick Actions -->
        <div class="space-y-1.5 border-t border-default pt-4">
          <p class="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Quick actions
          </p>

          <button
            type="button"
            class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-default transition-colors hover:bg-elevated"
            @click="handleAction('generate')"
          >
            <UIcon name="i-lucide-file-down" class="size-4 text-primary" />
            <span>{{ hasPreview ? 'Download Excel WAR' : 'Load this week' }}</span>
          </button>

          <button
            type="button"
            :disabled="!hasPreview"
            class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors"
            :class="hasPreview ? 'text-default hover:bg-elevated' : 'cursor-not-allowed text-muted opacity-45'"
            @click="handleAction('clean')"
          >
            <UIcon name="i-lucide-sparkles" class="size-4 text-primary" />
            <span>Tidy all bullet lines</span>
          </button>

          <button
            type="button"
            :disabled="!canUndo"
            class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors"
            :class="canUndo ? 'text-default hover:bg-elevated' : 'cursor-not-allowed text-muted opacity-45'"
            @click="handleAction('undo')"
          >
            <UIcon name="i-lucide-undo-2" class="size-4 text-muted" />
            <span>Undo last edit</span>
          </button>

          <button
            type="button"
            class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-default transition-colors hover:bg-elevated"
            @click="handleAction('command')"
          >
            <UIcon name="i-lucide-search" class="size-4 text-muted" />
            <span>Open command menu</span>
          </button>

          <button
            type="button"
            class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-default transition-colors hover:bg-elevated"
            @click="handleAction('setup')"
          >
            <UIcon name="i-lucide-compass" class="size-4 text-muted" />
            <span>Re-run 3-step setup</span>
          </button>
        </div>

        <!-- Bottom Theme Switch -->
        <div class="mt-auto border-t border-default pt-4">
          <ClientOnly>
            <button
              type="button"
              class="flex min-h-11 w-full items-center justify-between rounded-xl border border-default bg-elevated/50 px-3.5 py-2 text-sm font-medium text-highlighted transition-colors hover:bg-elevated"
              @click="handleAction('theme')"
            >
              <span class="inline-flex items-center gap-2.5">
                <UIcon :name="isDark ? 'i-lucide-moon' : 'i-lucide-sun'" class="size-4 text-primary" />
                <span>{{ isDark ? 'Dark mode' : 'Light mode' }}</span>
              </span>
              <span class="text-xs text-muted">Switch</span>
            </button>
          </ClientOnly>
        </div>
      </div>
    </template>
  </USlideover>
</template>
