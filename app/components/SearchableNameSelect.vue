<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
  modelValue: string
  names: string[]
  loading?: boolean
  placeholder?: string
  id?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  select: [value: string]
}>()

const isOpen = ref(false)
const activeIndex = ref(-1)

const filteredNames = computed(() => {
  const query = props.modelValue.trim().toLowerCase()
  if (!query) return props.names
  return props.names.filter((name) => name.toLowerCase().includes(query))
})

function onFocus() {
  if (props.names.length > 0) {
    isOpen.value = true
  }
}

function onBlur() {
  setTimeout(() => {
    isOpen.value = false
    activeIndex.value = -1
  }, 150)
}

function onInput(value: string) {
  emit('update:modelValue', value)
  if (props.names.length > 0) {
    isOpen.value = true
    activeIndex.value = -1
  }
}

function chooseName(name: string) {
  emit('update:modelValue', name)
  emit('select', name)
  isOpen.value = false
  activeIndex.value = -1
}

function onKeydown(event: KeyboardEvent) {
  if (!isOpen.value && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    if (props.names.length > 0) {
      isOpen.value = true
    }
    return
  }

  if (!isOpen.value || filteredNames.value.length === 0) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % filteredNames.value.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value =
      activeIndex.value <= 0 ? filteredNames.value.length - 1 : activeIndex.value - 1
  } else if (event.key === 'Enter' && activeIndex.value >= 0) {
    event.preventDefault()
    const picked = filteredNames.value[activeIndex.value]
    if (picked) chooseName(picked)
  } else if (event.key === 'Escape') {
    isOpen.value = false
    activeIndex.value = -1
  }
}
</script>

<template>
  <div class="relative w-full">
    <div class="relative flex items-center">
      <UInput
        :id="id"
        :model-value="modelValue"
        :loading="loading"
        :placeholder="placeholder || 'Search or type your name...'"
        autocomplete="off"
        role="combobox"
        :aria-expanded="isOpen && filteredNames.length > 0"
        icon="i-lucide-user-search"
        class="w-full"
        :ui="{ base: names.length > 0 ? 'pr-9' : '' }"
        @focus="onFocus"
        @blur="onBlur"
        @update:model-value="onInput(String($event ?? ''))"
        @keydown="onKeydown"
      />
      <button
        v-if="names.length > 0"
        type="button"
        tabindex="-1"
        :aria-label="isOpen ? 'Close name list' : 'Open name list'"
        class="absolute right-2.5 flex items-center justify-center text-muted hover:text-highlighted"
        @mousedown.prevent="isOpen = !isOpen"
      >
        <UIcon :name="isOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4" />
      </button>
    </div>

    <ul
      v-if="isOpen && names.length > 0"
      role="listbox"
      class="absolute z-40 mt-1.5 max-h-60 w-full overflow-y-auto rounded-lg border border-default bg-default p-1 shadow-lg"
    >
      <li
        v-for="(name, idx) in filteredNames"
        :key="name"
        role="option"
        :aria-selected="name.toLowerCase() === modelValue.trim().toLowerCase()"
        class="flex cursor-pointer items-center justify-between rounded-md px-3 py-2 text-sm transition-colors"
        :class="[
          idx === activeIndex ? 'bg-primary/10 text-primary' : 'text-default hover:bg-elevated',
          name.toLowerCase() === modelValue.trim().toLowerCase() ? 'font-semibold' : ''
        ]"
        @mousedown.prevent="chooseName(name)"
      >
        <span>{{ name }}</span>
        <UIcon
          v-if="name.toLowerCase() === modelValue.trim().toLowerCase()"
          name="i-lucide-check"
          class="size-4 text-primary"
        />
      </li>
      <li
        v-if="filteredNames.length === 0"
        class="px-3 py-2 text-sm text-muted"
      >
        No matching names found
      </li>
    </ul>
  </div>
</template>
