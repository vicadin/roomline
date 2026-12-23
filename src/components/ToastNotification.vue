<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, X } from '@lucide/vue';
import type { ToastMessage } from '@/composables/useBookings';

defineProps<{
  toast: ToastMessage | null;
}>();

const emit = defineEmits<{
  (e: 'dismiss'): void;
}>();
</script>

<template>
  <div
    aria-live="polite"
    aria-atomic="true"
    class="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4"
  >
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-if="toast"
        :key="toast.id"
        role="status"
        class="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg border bg-surface px-4 py-3 text-sm shadow-md"
        :class="{
          'border-success-border text-ink': toast.tone === 'success',
          'border-danger-border text-ink': toast.tone === 'error',
          'border-line text-ink': toast.tone === 'info',
        }"
      >
        <CheckCircle2
          v-if="toast.tone === 'success'"
          class="h-4 w-4 shrink-0 text-success"
          aria-hidden="true"
        />
        <AlertCircle
          v-else-if="toast.tone === 'error'"
          class="h-4 w-4 shrink-0 text-danger"
          aria-hidden="true"
        />
        <Info v-else class="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />

        <span class="leading-snug">{{ toast.text }}</span>

        <button
          type="button"
          aria-label="Dismiss notification"
          class="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
          @click="emit('dismiss')"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </Transition>
  </div>
</template>
