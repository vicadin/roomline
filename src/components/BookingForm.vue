<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AlertCircle, AlertTriangle, Loader2, Trash2 } from '@lucide/vue';
import type { ConflictState } from '@/composables/useBookings';
import {
  formatPresetLabel,
  getEndTimeOptions,
  getStartTimeOptions,
  type Booking,
} from '@/model/booking';
import {
  DURATION_PRESETS,
  MAX_DURATION_MINUTES,
  MAX_TITLE_LENGTH,
  MIN_DURATION_MINUTES,
  WORKDAY_END_MINUTES,
} from '@/model/constants';
import { findFirstAvailableSlot, isPastSlot, type ValidationResult } from '@/model/validation';
import { formatDuration, formatFullDate, parseTimeToMinutes } from '@/utils/dateTime';

const props = defineProps<{
  mode: 'create' | 'edit';
  selectedDate: string;
  bookings: Booking[];
  start: string;
  end: string;
  title: string;
  editingBooking: Booking | null;
  validation: ValidationResult;
  conflictState: ConflictState | null;
  serverError: string | null;
  isSubmitting: boolean;
  isDeleting: boolean;
  isPastDay: boolean;
  now: Date;
}>();

const emit = defineEmits<{
  (e: 'update:start', value: string): void;
  (e: 'update:end', value: string): void;
  (e: 'update:title', value: string): void;
  (e: 'submit'): void;
  (e: 'cancel-edit'): void;
  (e: 'delete'): void;
  (e: 'apply-preset', durationMinutes: number): void;
}>();

const confirmDeleteOpen = ref(false);

const startOptions = getStartTimeOptions();
const endOptions = getEndTimeOptions();

watch(
  () => [props.mode, props.editingBooking?.id],
  () => {
    confirmDeleteOpen.value = false;
  },
);

const fullDateLabel = computed(() => formatFullDate(props.selectedDate));

const startMinutes = computed(() => parseTimeToMinutes(props.start));
const endMinutes = computed(() => parseTimeToMinutes(props.end));

const durationMinutes = computed(() => {
  if (!Number.isFinite(startMinutes.value) || !Number.isFinite(endMinutes.value)) return 0;
  return endMinutes.value - startMinutes.value;
});

const durationLabel = computed(() => {
  if (durationMinutes.value <= 0) return '—';
  return formatDuration(durationMinutes.value);
});

const isDateReadOnly = computed(() => props.mode === 'create' && props.isPastDay);

const startIssue = computed(() => props.validation.issues.find((i) => i.field === 'start'));
const endIssue = computed(() => props.validation.issues.find((i) => i.field === 'end'));
const titleIssue = computed(() => props.validation.issues.find((i) => i.field === 'title'));
const formIssues = computed(() =>
  props.validation.issues.filter((i) => i.field === 'form' || i.field === 'date'),
);

const isUnchangedEdit = computed(() => {
  if (props.mode !== 'edit' || !props.editingBooking) return false;
  return (
    props.editingBooking.start === props.start &&
    props.editingBooking.end === props.end &&
    (props.editingBooking.title ?? '') === props.title.trim()
  );
});

function isStartOptionDisabled(option: string): boolean {
  if (isDateReadOnly.value) return true;
  if (props.mode === 'edit' && props.editingBooking?.start === option) return false;
  return isPastSlot(props.selectedDate, option, props.now);
}

function isEndOptionDisabled(option: string): boolean {
  if (isDateReadOnly.value) return true;
  const optMin = parseTimeToMinutes(option);
  if (!Number.isFinite(startMinutes.value)) return false;
  if (optMin <= startMinutes.value) return true;
  return false;
}

function isPresetDisabled(minutes: number): boolean {
  if (isDateReadOnly.value || !Number.isFinite(startMinutes.value)) return true;
  return startMinutes.value + minutes > WORKDAY_END_MINUTES;
}

function onConfirmDelete(): void {
  emit('delete');
}

const suggestedAlternative = computed<{ start: string; end: string } | null>(() => {
  const conflict = props.conflictState?.conflictingBooking;
  if (!conflict) return null;

  const conflictEnd = parseTimeToMinutes(conflict.end);
  const desired =
    durationMinutes.value >= MIN_DURATION_MINUTES && durationMinutes.value <= MAX_DURATION_MINUTES
      ? durationMinutes.value
      : 60;
  const excludeId = props.mode === 'edit' ? props.editingBooking?.id : undefined;

  return findFirstAvailableSlot(props.selectedDate, props.bookings, {
    fromMinutes: conflictEnd,
    durations: [desired, MIN_DURATION_MINUTES],
    excludeId,
    now: props.now,
  });
});

function applySuggestedTime(): void {
  const suggestion = suggestedAlternative.value;
  if (!suggestion) return;
  emit('update:start', suggestion.start);
  emit('update:end', suggestion.end);
}
</script>

<template>
  <aside
    aria-label="Booking editor"
    class="rounded-xl border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-24"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 class="font-display text-lg font-semibold text-ink">
          {{ mode === 'edit' ? 'Edit booking' : 'New booking' }}
        </h2>
        <p class="mt-0.5 text-sm text-ink-secondary">
          {{ fullDateLabel }}
        </p>
      </div>

      <button
        v-if="mode === 'edit'"
        type="button"
        class="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2"
        @click="emit('cancel-edit')"
      >
        Cancel
      </button>
    </div>

    <div
      v-if="isDateReadOnly"
      role="status"
      class="mt-4 flex items-start gap-2.5 rounded-lg border border-line bg-subtle/70 p-3.5 text-sm text-ink-secondary"
    >
      <AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
      <p>This date is in the past. Choose today or an upcoming date to create a booking.</p>
    </div>

    <div
      v-if="conflictState"
      role="alert"
      aria-live="assertive"
      class="mt-4 rounded-lg border border-danger-border bg-danger-soft p-3.5 text-sm text-danger"
    >
      <div class="flex items-start gap-2.5">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div class="min-w-0">
          <p class="font-semibold">Time slot was just taken (409 Conflict)</p>
          <p class="mt-1 text-red-800/90">
            {{ conflictState.message }} The schedule has been refreshed and your inputs were kept so
            you can adjust the time.
          </p>
          <button
            v-if="suggestedAlternative"
            type="button"
            class="mt-2.5 inline-flex items-center rounded-md border border-danger-border bg-surface px-2.5 py-1 text-xs font-medium text-danger transition-colors hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2"
            @click="applySuggestedTime"
          >
            Shift to {{ suggestedAlternative.start }}–{{ suggestedAlternative.end }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="serverError && !conflictState"
      role="alert"
      class="mt-4 flex items-start gap-2.5 rounded-lg border border-danger-border bg-danger-soft p-3.5 text-sm text-danger"
    >
      <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>{{ serverError }}</p>
    </div>

    <form class="mt-5 space-y-5" novalidate @submit.prevent="emit('submit')">
      <div>
        <div class="flex items-baseline justify-between gap-2">
          <label for="booking-title" class="text-sm font-medium text-ink"> Meeting title </label>
          <span class="text-xs text-ink-muted">Optional</span>
        </div>
        <input
          id="booking-title"
          type="text"
          :value="title"
          :disabled="isDateReadOnly || isSubmitting"
          :maxlength="MAX_TITLE_LENGTH"
          placeholder="e.g. Sprint planning"
          :aria-invalid="Boolean(titleIssue)"
          :aria-describedby="titleIssue ? 'title-error' : undefined"
          class="mt-1.5 h-11 w-full rounded-lg border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted/75 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-1px] disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
          :class="titleIssue ? 'border-danger' : 'border-line hover:border-line-strong'"
          @input="emit('update:title', ($event.target as HTMLInputElement).value)"
        />
        <p
          v-if="titleIssue"
          id="title-error"
          role="alert"
          class="mt-1.5 flex items-center gap-1.5 text-xs text-danger"
        >
          <AlertCircle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {{ titleIssue.message }}
        </p>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="booking-start" class="block text-sm font-medium text-ink"> Start </label>
          <select
            id="booking-start"
            :value="start"
            :disabled="isDateReadOnly || isSubmitting"
            :aria-invalid="Boolean(startIssue)"
            :aria-describedby="startIssue ? 'start-error' : undefined"
            class="mt-1.5 h-11 w-full rounded-lg border bg-surface px-3 font-mono text-sm text-ink tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-1px] disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
            :class="startIssue ? 'border-danger' : 'border-line hover:border-line-strong'"
            @change="emit('update:start', ($event.target as HTMLSelectElement).value)"
          >
            <option
              v-for="opt in startOptions"
              :key="opt"
              :value="opt"
              :disabled="isStartOptionDisabled(opt)"
            >
              {{ opt }}
            </option>
          </select>
        </div>

        <div>
          <label for="booking-end" class="block text-sm font-medium text-ink"> End </label>
          <select
            id="booking-end"
            :value="end"
            :disabled="isDateReadOnly || isSubmitting"
            :aria-invalid="Boolean(endIssue)"
            :aria-describedby="endIssue ? 'end-error' : undefined"
            class="mt-1.5 h-11 w-full rounded-lg border bg-surface px-3 font-mono text-sm text-ink tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-1px] disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted"
            :class="endIssue ? 'border-danger' : 'border-line hover:border-line-strong'"
            @change="emit('update:end', ($event.target as HTMLSelectElement).value)"
          >
            <option
              v-for="opt in endOptions"
              :key="opt"
              :value="opt"
              :disabled="isEndOptionDisabled(opt)"
            >
              {{ opt }}
            </option>
          </select>
        </div>
      </div>

      <div v-if="startIssue || endIssue" aria-live="polite" class="space-y-1.5">
        <p
          v-if="startIssue"
          id="start-error"
          role="alert"
          class="flex items-start gap-1.5 text-xs text-danger"
        >
          <AlertCircle class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {{ startIssue.message }}
        </p>
        <p
          v-if="endIssue"
          id="end-error"
          role="alert"
          class="flex items-start gap-1.5 text-xs text-danger"
        >
          <AlertCircle class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {{ endIssue.message }}
        </p>
      </div>

      <div>
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-medium text-ink-secondary">Quick duration</span>
          <span class="font-mono text-ink tabular-nums">{{ durationLabel }}</span>
        </div>
        <div role="group" aria-label="Duration presets" class="mt-2 grid grid-cols-4 gap-2">
          <button
            v-for="preset in DURATION_PRESETS"
            :key="preset"
            type="button"
            :disabled="isPresetDisabled(preset) || isSubmitting"
            :aria-pressed="durationMinutes === preset"
            class="h-9 rounded-lg border font-mono text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              durationMinutes === preset
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:bg-subtle hover:text-ink'
            "
            @click="emit('apply-preset', preset)"
          >
            {{ formatPresetLabel(preset) }}
          </button>
        </div>
      </div>

      <div v-if="formIssues.length > 0 && !conflictState" aria-live="polite" class="space-y-1.5">
        <p
          v-for="issue in formIssues"
          :key="`${issue.code}-${issue.field}`"
          role="alert"
          class="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-soft px-3 py-2.5 text-xs text-danger"
        >
          <AlertCircle class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{{ issue.message }}</span>
        </p>
      </div>

      <button
        type="submit"
        :disabled="
          isDateReadOnly || !validation.valid || isSubmitting || isDeleting || isUnchangedEdit
        "
        class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" aria-hidden="true" />
        {{
          isSubmitting
            ? mode === 'edit'
              ? 'Saving changes...'
              : 'Booking slot...'
            : mode === 'edit'
              ? 'Save changes'
              : 'Book slot'
        }}
      </button>

      <p class="text-center text-xs text-ink-muted">
        09:00-18:00 · 30 min to 2 hrs · Back-to-back allowed
      </p>
    </form>

    <div v-if="mode === 'edit'" class="mt-6 border-t border-line pt-5">
      <div v-if="!confirmDeleteOpen">
        <button
          type="button"
          :disabled="isSubmitting || isDeleting"
          class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-danger transition-colors hover:border-danger-border hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
          @click="confirmDeleteOpen = true"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
          Delete booking
        </button>
      </div>

      <div
        v-else
        role="region"
        aria-label="Confirm deletion"
        class="rounded-lg border border-danger-border bg-danger-soft p-3.5"
      >
        <p class="text-sm font-medium text-ink">Delete this booking?</p>
        <p class="mt-0.5 text-xs text-ink-secondary">
          {{ start }}-{{ end }} will become available immediately.
        </p>
        <div class="mt-3 flex items-center gap-2">
          <button
            type="button"
            :disabled="isDeleting"
            class="h-9 flex-1 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1"
            @click="confirmDeleteOpen = false"
          >
            Keep booking
          </button>
          <button
            type="button"
            :disabled="isDeleting"
            class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-danger px-3 text-xs font-medium text-white transition-colors hover:bg-danger-hover disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1"
            @click="onConfirmDelete"
          >
            <Loader2 v-if="isDeleting" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {{ isDeleting ? 'Deleting...' : 'Confirm delete' }}
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>
