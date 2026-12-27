<script setup lang="ts">
import { onMounted, ref } from 'vue'

defineProps<{
  filename: string
  periodCovered: string
  totalHours: number
  exporting: boolean
}>()

const emit = defineEmits<{
  downloadAgain: []
  openHistory: []
  backToWeek: []
}>()

interface ConfettiPiece {
  id: number
  left: string
  color: string
  delay: string
  duration: string
  dx: string
  rot: string
}

const confettiPieces = ref<ConfettiPiece[]>([])

onMounted(() => {
  const palette = ['var(--color-leaf-200)', 'var(--color-leaf-300)', 'var(--color-leaf-400)', '#ffffff']
  confettiPieces.value = Array.from({ length: 22 }, (_, i) => ({
    id: i,
    left: `${4 + (i * 92) / 21}%`,
    color: palette[i % palette.length]!,
    delay: `${(i % 6) * 65}ms`,
    duration: `${1.15 + (i % 5) * 0.16}s`,
    dx: `${((i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 14))}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (180 + (i % 3) * 90)}deg`
  }))
})
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <div class="brand-hero-gradient relative overflow-hidden rounded-3xl px-6 py-12 text-center shadow-md sm:px-10">
      <!-- Brief green confetti celebration (hidden under prefers-reduced-motion) -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <span
          v-for="piece in confettiPieces"
          :key="piece.id"
          class="war-confetti-piece"
          :style="{
            left: piece.left,
            backgroundColor: piece.color,
            animationDelay: piece.delay,
            '--confetti-dur': piece.duration,
            '--confetti-dx': piece.dx,
            '--confetti-rot': piece.rot
          }"
        />
      </div>

      <div class="relative z-10 flex flex-col items-center">
        <div class="mb-4 flex size-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
          <UIcon name="i-lucide-party-popper" class="size-8 text-white" />
        </div>

        <h2 class="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Your week is wrapped up!
        </h2>
        <p class="mt-2 max-w-md text-sm text-white/85 sm:text-base">
          Your Excel report for <strong>{{ periodCovered }}</strong> has been generated and saved to your browser history.
        </p>

        <div class="mt-6 grid w-full max-w-md grid-cols-1 gap-3 rounded-2xl bg-white/10 p-4 text-left ring-1 ring-white/20 sm:grid-cols-2">
          <div class="min-w-0 sm:col-span-2">
            <p class="text-[11px] font-medium uppercase tracking-wide text-white/70">Filename</p>
            <p class="truncate font-mono text-sm font-semibold text-white">{{ filename }}</p>
          </div>
          <div>
            <p class="text-[11px] font-medium uppercase tracking-wide text-white/70">Total hours</p>
            <p class="text-lg font-bold text-white">{{ totalHours.toFixed(2) }} hrs</p>
          </div>
          <div>
            <p class="text-[11px] font-medium uppercase tracking-wide text-white/70">Template</p>
            <p class="text-sm font-semibold text-white">WAR (unchanged)</p>
          </div>
        </div>

        <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
          <UButton
            color="neutral"
            variant="solid"
            size="lg"
            icon="i-lucide-download"
            :loading="exporting"
            class="bg-white text-leaf-800 hover:bg-leaf-50"
            @click="emit('downloadAgain')"
          >
            Download
          </UButton>
          <UButton
            color="neutral"
            variant="outline"
            size="lg"
            icon="i-lucide-history"
            class="border-white/40 text-white hover:bg-white/10"
            @click="emit('openHistory')"
          >
            Open history
          </UButton>
        </div>

        <button
          type="button"
          class="mt-5 text-xs font-medium text-white/80 underline-offset-4 hover:text-white hover:underline"
          @click="emit('backToWeek')"
        >
          Back to week view
        </button>
      </div>
    </div>
  </div>
</template>
