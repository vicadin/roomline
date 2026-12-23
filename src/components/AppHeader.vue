<script setup lang="ts">
import { Plus } from '@lucide/vue';

defineProps<{
  canCreate: boolean;
}>();

const emit = defineEmits<{
  (e: 'new-booking'): void;
}>();
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
    <div
      class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8"
    >
      <a
        href="#schedule"
        class="font-display text-lg font-bold tracking-[-0.025em] text-ink whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:rounded-sm"
      >
        Roomline
      </a>

      <button
        type="button"
        :disabled="!canCreate"
        class="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2"
        @click="emit('new-booking')"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />
        New booking
      </button>
    </div>
  </header>
</template>
