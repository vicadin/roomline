import { computed, nextTick, ref, watch, type Ref } from 'vue';
import type { Booking } from '@/model/booking';
import { WORKDAY_END_MINUTES } from '@/model/constants';
import {
  findConflictingBooking,
  isPastDate,
  suggestNextAvailableSlot,
  validateBooking,
} from '@/model/validation';
import { formatMinutesToTime, parseTimeToMinutes } from '@/utils/dateTime';
import type { ConflictState } from './useBookings';

export interface UseBookingFormOptions {
  selectedDate: Ref<string>;
  bookings: Ref<Booking[]>;
  isLoading: Ref<boolean>;
  loadError: Ref<string | null>;
  conflictState: Ref<ConflictState | null>;
  serverError: Ref<string | null>;
  now: Ref<Date>;
  clearFeedback: () => void;
  focusContainer?: Ref<HTMLElement | null>;
}

export function useBookingForm(options: UseBookingFormOptions) {
  const {
    selectedDate,
    bookings,
    isLoading,
    loadError,
    conflictState,
    serverError,
    now,
    clearFeedback,
    focusContainer,
  } = options;

  const mode = ref<'create' | 'edit'>('create');
  const editingBookingId = ref<string | null>(null);
  const start = ref('10:00');
  const end = ref('11:00');
  const title = ref('');
  const isDraftActive = ref(false);
  const seededDate = ref<string | null>(null);

  const isPastDay = computed(() => isPastDate(selectedDate.value, now.value));

  const editingBooking = computed<Booking | null>(() => {
    if (!editingBookingId.value) return null;
    return bookings.value.find((b) => b.id === editingBookingId.value) ?? null;
  });

  const validation = computed(() =>
    validateBooking(
      {
        date: selectedDate.value,
        start: start.value,
        end: end.value,
        title: title.value,
      },
      {
        existingBookings: bookings.value,
        excludeId: mode.value === 'edit' ? (editingBookingId.value ?? undefined) : undefined,
        originalBooking: mode.value === 'edit' ? (editingBooking.value ?? undefined) : undefined,
        now: now.value,
      },
    ),
  );

  const showDraftPreview = computed(() => {
    if (isLoading.value || loadError.value) return false;
    if (mode.value === 'create' && isPastDay.value) return false;
    if (mode.value === 'edit') return true;
    return isDraftActive.value || Boolean(conflictState.value);
  });

  function pickDefaultSlot(): void {
    const suggestion = suggestNextAvailableSlot(selectedDate.value, bookings.value, now.value, 60);
    start.value = suggestion.start;
    end.value = suggestion.end;
  }

  function resetToCreate(): void {
    mode.value = 'create';
    editingBookingId.value = null;
    title.value = '';
    isDraftActive.value = false;
    clearFeedback();
    pickDefaultSlot();
  }

  function focusEditor(): void {
    void nextTick(() => {
      if (window.innerWidth < 1024) {
        focusContainer?.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      const titleInput = document.getElementById('booking-title') as HTMLInputElement | null;
      if (titleInput && !titleInput.disabled) {
        titleInput.focus({ preventScroll: true });
      }
    });
  }

  function startCreate(): void {
    if (isPastDay.value) return;
    resetToCreate();
    isDraftActive.value = true;
    focusEditor();
  }

  function selectSlot(slotStart: string): void {
    mode.value = 'create';
    editingBookingId.value = null;
    clearFeedback();

    const startMin = parseTimeToMinutes(slotStart);
    const candidate1h = formatMinutesToTime(Math.min(startMin + 60, WORKDAY_END_MINUTES));
    const candidate30m = formatMinutesToTime(Math.min(startMin + 30, WORKDAY_END_MINUTES));

    start.value = slotStart;
    const conflicts1h =
      startMin + 60 <= WORKDAY_END_MINUTES
        ? findConflictingBooking(
            { date: selectedDate.value, start: slotStart, end: candidate1h },
            bookings.value,
          )
        : true;

    end.value = conflicts1h ? candidate30m : candidate1h;
    isDraftActive.value = true;
    focusEditor();
  }

  function startEdit(booking: Booking): void {
    mode.value = 'edit';
    editingBookingId.value = booking.id;
    start.value = booking.start;
    end.value = booking.end;
    title.value = booking.title ?? '';
    isDraftActive.value = true;
    clearFeedback();
    focusEditor();
  }

  function setStart(value: string): void {
    start.value = value;
    isDraftActive.value = true;
  }

  function setEnd(value: string): void {
    end.value = value;
    isDraftActive.value = true;
  }

  function setTitle(value: string): void {
    title.value = value;
    if (value.trim().length > 0) {
      isDraftActive.value = true;
    }
  }

  function applyPreset(durationMinutes: number): void {
    const startMin = parseTimeToMinutes(start.value);
    if (!Number.isFinite(startMin)) return;
    const nextEnd = startMin + durationMinutes;
    if (nextEnd <= WORKDAY_END_MINUTES) {
      end.value = formatMinutesToTime(nextEnd);
      isDraftActive.value = true;
    }
  }

  watch(selectedDate, () => {
    mode.value = 'create';
    editingBookingId.value = null;
    title.value = '';
    isDraftActive.value = false;
    seededDate.value = null;
    clearFeedback();
  });

  watch([isLoading, selectedDate], ([loading, date]) => {
    if (!loading && mode.value === 'create' && seededDate.value !== date) {
      if (!conflictState.value) {
        pickDefaultSlot();
      }
      seededDate.value = date;
    }
  });

  watch([start, end], () => {
    if (serverError.value) {
      serverError.value = null;
    }
  });

  return {
    mode,
    editingBookingId,
    editingBooking,
    start,
    end,
    title,
    isPastDay,
    validation,
    showDraftPreview,
    startCreate,
    selectSlot,
    startEdit,
    setStart,
    setEnd,
    setTitle,
    cancelEdit: resetToCreate,
    resetToCreate,
    applyPreset,
  };
}
