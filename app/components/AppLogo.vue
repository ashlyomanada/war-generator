<script setup lang="ts">
withDefaults(defineProps<{
  size?: number
}>(), {
  size: 38
})
</script>

<template>
  <!-- Original geometric "wrapped week" mark (not an Excel or Google Sheets logo) -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    class="shrink-0"
  >
    <rect x="2" y="2" width="36" height="36" rx="10" fill="currentColor" fill-opacity="0.18" />
    <rect x="2.75" y="2.75" width="34.5" height="34.5" rx="9.25" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.5" />
    <!-- Stacked week bars wrapped with a ribbon checkmark -->
    <rect x="9" y="10" width="14" height="3.8" rx="1.9" fill="currentColor" />
    <rect x="9" y="17.5" width="22" height="3.8" rx="1.9" fill="currentColor" fill-opacity="0.82" />
    <rect x="9" y="25" width="12" height="3.8" rx="1.9" fill="currentColor" fill-opacity="0.62" />
    <path
      d="M23.5 26.8L26.5 29.6L32 23.8"
      stroke="currentColor"
      stroke-width="2.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
