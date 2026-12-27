<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  completed: number
  total: number
  size?: number
  strokeWidth?: number
  label?: string
}>(), {
  size: 64,
  strokeWidth: 7,
  label: ''
})

const radius = computed(() => (props.size - props.strokeWidth) / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const ratio = computed(() => {
  if (props.total <= 0) return 0
  return Math.max(0, Math.min(1, props.completed / props.total))
})
const dashOffset = computed(() => circumference.value * (1 - ratio.value))
const center = computed(() => props.size / 2)
</script>

<template>
  <div class="inline-flex items-center gap-3.5" role="status" :aria-label="`${completed} of ${total} days ready`">
    <div class="relative shrink-0" :style="{ width: `${size}px`, height: `${size}px` }">
      <svg :width="size" :height="size" class="-rotate-90">
        <circle
          :cx="center"
          :cy="center"
          :r="radius"
          fill="none"
          stroke-width="var(--ring-stroke)"
          class="stroke-neutral-200 dark:stroke-neutral-700"
          :style="{ '--ring-stroke': `${strokeWidth}px` }"
        />
        <circle
          :cx="center"
          :cy="center"
          :r="radius"
          fill="none"
          stroke-width="var(--ring-stroke)"
          stroke-linecap="round"
          class="stroke-primary transition-[stroke-dashoffset] duration-250 ease-out"
          :style="{
            '--ring-stroke': `${strokeWidth}px`,
            strokeDasharray: `${circumference}`,
            strokeDashoffset: `${dashOffset}`
          }"
        />
      </svg>
      <div class="absolute inset-0 flex items-center justify-center text-sm font-bold text-highlighted">
        {{ completed }}/{{ total }}
      </div>
    </div>

    <div class="min-w-0">
      <p class="text-sm font-semibold text-highlighted">
        {{ completed }} of {{ total }} days ready
      </p>
      <p class="text-xs text-muted">
        {{ label || (completed === total && total > 0 ? 'All set to wrap up your week.' : 'Fill or review flagged days to finish.') }}
      </p>
    </div>
  </div>
</template>
