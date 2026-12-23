<script setup lang="ts">
import { computed, ref } from 'vue';
import AppHeader from '@/components/AppHeader.vue';
import BookingForm from '@/components/BookingForm.vue';
import DayTimeline from '@/components/DayTimeline.vue';
import ScheduleToolbar from '@/components/ScheduleToolbar.vue';
import ToastNotification from '@/components/ToastNotification.vue';
import { useBookingForm } from '@/composables/useBookingForm';
import { useBookings } from '@/composables/useBookings';
import { useClock } from '@/composables/useClock';
import { getTotalBookedMinutes } from '@/model/booking';
import { ROOM_META, ROOM_NAME, WORKDAY_END, WORKDAY_START } from '@/model/constants';
import { formatDuration, formatLocalDate, shiftDate } from '@/utils/dateTime';

const { now } = useClock();
const todayDate = computed(() => formatLocalDate(now.value));
const isSimulatingConflict = ref(false);
const formContainerRef = ref<HTMLElement | null>(null);

const {
  selectedDate,
  bookings,
  isLoading,
  isRefreshing,
  isSubmitting,
  isDeleting,
  loadError,
  conflictState,
  serverError,
  toast,
  clearFeedback,
  dismissToast,
  retryLoad,
  createBooking,
  updateBooking,
  deleteBooking,
  simulateConcurrentBooking,
} = useBookings({ now });

const form = useBookingForm({
  selectedDate,
  bookings,
  isLoading,
  loadError,
  conflictState,
  serverError,
  now,
  clearFeedback,
  focusContainer: formContainerRef,
});

const totalBookedLabel = computed(() => {
  if (bookings.value.length === 0) return 'Open all day';
  const count = bookings.value.length === 1 ? '1 booking' : `${bookings.value.length} bookings`;
  return `${count} · ${formatDuration(getTotalBookedMinutes(bookings.value))} booked`;
});

async function handleSubmit(): Promise<void> {
  if (!form.validation.value.valid) return;

  if (form.mode.value === 'edit' && form.editingBookingId.value) {
    const outcome = await updateBooking(form.editingBookingId.value, {
      date: selectedDate.value,
      start: form.start.value,
      end: form.end.value,
      title: form.title.value,
    });
    if (outcome.ok) form.resetToCreate();
    return;
  }

  const outcome = await createBooking({
    date: selectedDate.value,
    start: form.start.value,
    end: form.end.value,
    title: form.title.value,
  });
  // On 409 conflict: keep draft inputs intact so the user can adjust and retry.
  if (outcome.ok) form.resetToCreate();
}

async function handleDelete(): Promise<void> {
  if (!form.editingBookingId.value) return;
  const ok = await deleteBooking(form.editingBookingId.value);
  if (ok) form.resetToCreate();
}

async function handleSimulateConflict(): Promise<void> {
  if (form.isPastDay.value || form.mode.value === 'edit' || isSimulatingConflict.value) return;
  isSimulatingConflict.value = true;
  try {
    await simulateConcurrentBooking(form.start.value, form.end.value);
  } finally {
    isSimulatingConflict.value = false;
  }
}
</script>

<template>
  <div id="schedule" class="min-h-screen bg-canvas text-ink">
    <AppHeader :can-create="!form.isPastDay.value" @new-booking="form.startCreate" />

    <main class="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-6 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[28px]">
            {{ ROOM_NAME }}
          </h1>
          <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-secondary">
            <span>{{ ROOM_META }}</span>
            <span aria-hidden="true">·</span>
            <span class="font-mono text-[13px] tabular-nums"
              >{{ WORKDAY_START }}–{{ WORKDAY_END }}</span
            >
          </p>
        </div>

        <p v-if="!isLoading && !loadError" class="text-sm text-ink-muted tabular-nums">
          {{ totalBookedLabel }}
        </p>
      </div>

      <ScheduleToolbar
        :selected-date="selectedDate"
        :today-date="todayDate"
        :is-past-day="form.isPastDay.value"
        :is-editing="form.mode.value === 'edit'"
        :is-simulating-conflict="isSimulatingConflict"
        @update:selected-date="selectedDate = $event"
        @shift-date="selectedDate = shiftDate(selectedDate, $event)"
        @go-today="selectedDate = todayDate"
        @simulate-conflict="handleSimulateConflict"
      />

      <div class="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Room schedule">
          <DayTimeline
            :selected-date="selectedDate"
            :bookings="bookings"
            :selected-booking-id="form.editingBookingId.value"
            :draft-start="form.start.value"
            :draft-end="form.end.value"
            :draft-title="form.title.value"
            :draft-invalid="!form.validation.value.valid"
            :show-draft-preview="form.showDraftPreview.value"
            :is-loading="isLoading"
            :is-refreshing="isRefreshing"
            :load-error="loadError"
            :now="now"
            @select-slot="form.selectSlot"
            @select-booking="form.startEdit"
            @retry="retryLoad"
          />
        </section>

        <div ref="formContainerRef">
          <BookingForm
            :mode="form.mode.value"
            :selected-date="selectedDate"
            :bookings="bookings"
            :start="form.start.value"
            :end="form.end.value"
            :title="form.title.value"
            :editing-booking="form.editingBooking.value"
            :validation="form.validation.value"
            :conflict-state="conflictState"
            :server-error="serverError"
            :is-submitting="isSubmitting"
            :is-deleting="isDeleting"
            :now="now"
            @update:start="form.setStart"
            @update:end="form.setEnd"
            @update:title="form.setTitle"
            @submit="handleSubmit"
            @cancel-edit="form.cancelEdit"
            @delete="handleDelete"
            @apply-preset="form.applyPreset"
          />
        </div>
      </div>
    </main>

    <footer
      class="mx-auto mt-10 max-w-6xl border-t border-line px-4 py-6 text-xs text-ink-muted sm:px-6 lg:px-8"
    >
      <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <span>Roomline — Meeting Room Scheduler</span>
        <span
          >Mock API backed by localStorage · All business rules validated client &amp; server
          side</span
        >
      </div>
    </footer>

    <ToastNotification :toast="toast" @dismiss="dismissToast" />
  </div>
</template>
