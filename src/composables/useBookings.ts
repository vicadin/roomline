import { onScopeDispose, ref, watch, type Ref } from 'vue';
import { ApiError, bookingApi, type BookingApiClient } from '@/api';
import {
  sortBookings,
  type Booking,
  type BookingInput,
  type BookingUpdateInput,
} from '@/model/booking';
import { formatLocalDate } from '@/utils/dateTime';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  text: string;
}

export interface ConflictState {
  message: string;
  conflictingBooking?: Booking;
}

export interface SaveBookingOutcome {
  ok: boolean;
  booking?: Booking;
  conflict?: boolean;
}

export interface UseBookingsOptions {
  api?: BookingApiClient;
  initialDate?: string;
  now?: Ref<Date>;
}

export function useBookings(options: UseBookingsOptions = {}) {
  const api = options.api ?? bookingApi;
  const selectedDate = ref(
    options.initialDate ?? formatLocalDate(options.now?.value ?? new Date()),
  );
  const bookings = ref<Booking[]>([]);
  const isLoading = ref(true);
  const isRefreshing = ref(false);
  const isSubmitting = ref(false);
  const isDeleting = ref(false);
  const loadError = ref<string | null>(null);
  const conflictState = ref<ConflictState | null>(null);
  const serverError = ref<string | null>(null);
  const toast = ref<ToastMessage | null>(null);

  let activeRequestId = 0;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let toastSeq = 0;

  function showToast(text: string, tone: ToastTone = 'info'): void {
    if (toastTimer) clearTimeout(toastTimer);
    toastSeq += 1;
    toast.value = { id: toastSeq, tone, text };
    toastTimer = setTimeout(() => {
      toast.value = null;
    }, 4500);
  }

  function dismissToast(): void {
    if (toastTimer) clearTimeout(toastTimer);
    toast.value = null;
  }

  onScopeDispose(() => {
    if (toastTimer) clearTimeout(toastTimer);
  });

  function clearFeedback(): void {
    conflictState.value = null;
    serverError.value = null;
  }

  async function fetchBookings(
    date: string,
    mode: 'initial' | 'refresh' = 'initial',
  ): Promise<void> {
    const requestId = ++activeRequestId;
    if (mode === 'initial') {
      isLoading.value = true;
      loadError.value = null;
    } else {
      isRefreshing.value = true;
    }

    try {
      const items = await api.getBookings(date);
      // ignore stale responses if the user switched dates before this request settled
      if (requestId !== activeRequestId) return;
      bookings.value = sortBookings(items);
      loadError.value = null;
    } catch (err) {
      if (requestId !== activeRequestId) return;
      const message =
        err instanceof Error ? err.message : 'Unable to load bookings. Please try again.';
      if (mode === 'initial') {
        loadError.value = message;
      } else {
        showToast(message, 'error');
      }
    } finally {
      if (requestId === activeRequestId) {
        isLoading.value = false;
        isRefreshing.value = false;
      }
    }
  }

  watch(
    selectedDate,
    (nextDate) => {
      clearFeedback();
      void fetchBookings(nextDate, 'initial');
    },
    { immediate: true },
  );

  async function retryLoad(): Promise<void> {
    await fetchBookings(selectedDate.value, 'initial');
  }

  async function createBooking(input: BookingInput): Promise<SaveBookingOutcome> {
    isSubmitting.value = true;
    clearFeedback();

    try {
      const created = await api.createBooking(input);
      if (created.date === selectedDate.value) {
        bookings.value = sortBookings([...bookings.value, created]);
      }
      showToast(`Booked ${created.start}–${created.end}`, 'success');
      return { ok: true, booking: created };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        conflictState.value = {
          message: err.message,
          conflictingBooking: err.conflictingBooking,
        };
        await fetchBookings(selectedDate.value, 'refresh');
        return { ok: false, conflict: true };
      }

      serverError.value =
        err instanceof Error ? err.message : 'Could not save booking. Please try again.';
      return { ok: false };
    } finally {
      isSubmitting.value = false;
    }
  }

  async function updateBooking(id: string, patch: BookingUpdateInput): Promise<SaveBookingOutcome> {
    isSubmitting.value = true;
    clearFeedback();

    try {
      const updated = await api.updateBooking(id, patch);
      if (updated.date === selectedDate.value) {
        bookings.value = sortBookings(
          bookings.value.map((item) => (item.id === id ? updated : item)),
        );
      } else {
        bookings.value = bookings.value.filter((item) => item.id !== id);
      }
      showToast(`Updated ${updated.start}–${updated.end}`, 'success');
      return { ok: true, booking: updated };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        conflictState.value = {
          message: err.message,
          conflictingBooking: err.conflictingBooking,
        };
        await fetchBookings(selectedDate.value, 'refresh');
        return { ok: false, conflict: true };
      }

      if (err instanceof ApiError && err.status === 404) {
        serverError.value = err.message;
        await fetchBookings(selectedDate.value, 'refresh');
        return { ok: false };
      }

      serverError.value =
        err instanceof Error ? err.message : 'Could not update booking. Please try again.';
      return { ok: false };
    } finally {
      isSubmitting.value = false;
    }
  }

  async function deleteBooking(id: string): Promise<boolean> {
    isDeleting.value = true;
    clearFeedback();

    try {
      await api.deleteBooking(id);
      bookings.value = bookings.value.filter((item) => item.id !== id);
      showToast('Booking deleted', 'info');
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        bookings.value = bookings.value.filter((item) => item.id !== id);
        showToast('Booking was already removed on the server.', 'info');
        return true;
      }
      serverError.value =
        err instanceof Error ? err.message : 'Could not delete booking. Please try again.';
      return false;
    } finally {
      isDeleting.value = false;
    }
  }

  async function simulateConcurrentBooking(
    preferredStart: string,
    preferredEnd: string,
  ): Promise<Booking | null> {
    if (!api.simulateConcurrentBooking) return null;
    try {
      const injected = await api.simulateConcurrentBooking(
        selectedDate.value,
        preferredStart,
        preferredEnd,
      );
      if (injected) {
        showToast(
          `Conflict ready on server (${injected.start}–${injected.end}). Submit form to trigger 409.`,
          'info',
        );
      } else {
        showToast('No free slot left on this date to inject a conflict.', 'error');
      }
      return injected;
    } catch {
      showToast('Could not simulate a concurrent booking.', 'error');
      return null;
    }
  }

  return {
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
    showToast,
  };
}
