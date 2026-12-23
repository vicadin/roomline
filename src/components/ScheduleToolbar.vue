<script setup lang="ts">
import { computed } from 'vue';
import { Calendar, ChevronLeft, ChevronRight, Zap } from '@lucide/vue';
import { formatReadableDate, shiftDate } from '@/utils/dateTime';

const props = defineProps<{
  selectedDate: string;
  todayDate: string;
  isPastDay: boolean;
  isEditing: boolean;
  isSimulatingConflict: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:selectedDate', value: string): void;
  (e: 'simulate-conflict'): void;
}>();

const isToday = computed(() => props.selectedDate === props.todayDate);
const readableDate = computed(() => formatReadableDate(props.selectedDate, props.todayDate));

function onDateInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (target.value) {
    emit('update:selectedDate', target.value);
  }
}
</script>

<template>
  <section
    aria-label="Schedule controls"
    class="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between"
  >
    <div class="flex flex-wrap items-center gap-2">
      <div class="inline-flex items-center rounded-lg border border-line bg-surface">
        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-l-lg text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          aria-label="Previous day"
          @click="emit('update:selectedDate', shiftDate(selectedDate, -1))"
        >
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
        </button>

        <label
          class="relative flex h-10 cursor-pointer items-center gap-2 border-x border-line px-3.5 text-sm font-medium text-ink whitespace-nowrap transition-colors duration-150 hover:bg-subtle"
        >
          <Calendar class="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          <span class="tabular-nums">{{ readableDate }}</span>
          <input
            type="date"
            :value="selectedDate"
            aria-label="Select booking date"
            class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            @input="onDateInput"
          />
        </label>

        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-r-lg text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          aria-label="Next day"
          @click="emit('update:selectedDate', shiftDate(selectedDate, 1))"
        >
          <ChevronRight class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        :disabled="isToday"
        class="h-10 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium text-ink-secondary whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:cursor-default disabled:bg-subtle/60 disabled:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2"
        @click="emit('update:selectedDate', todayDate)"
      >
        Today
      </button>
    </div>

    <div class="flex items-center">
      <button
        type="button"
        :disabled="isPastDay || isEditing || isSimulatingConflict"
        :title="
          isEditing
            ? 'Cancel editing to simulate a concurrent conflict on a new booking'
            : 'Adds a hidden concurrent booking on the mock server so your next submit triggers a 409 Conflict'
        "
        class="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium text-ink-secondary whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-line-strong hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
        @click="emit('simulate-conflict')"
      >
        <Zap class="h-4 w-4 shrink-0" aria-hidden="true" />
        Simulate conflict
      </button>
    </div>
  </section>
</template>
