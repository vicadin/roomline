import { effectScope, nextTick, ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type BookingApiClient } from '@/api';
import type { Booking } from '@/model/booking';
import { useBookings } from './useBookings';

const DATE_A = '2026-12-23';
const DATE_B = '2026-12-24';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function runWithScope<T>(factory: () => T): { result: T; stop: () => void } {
  const scope = effectScope();
  const result = scope.run(factory)!;
  return { result, stop: () => scope.stop() };
}

describe('useBookings', () => {
  it('ignores stale responses when switching dates quickly', async () => {
    const first = createDeferred<Booking[]>();
    const second = createDeferred<Booking[]>();

    const api: BookingApiClient = {
      getBookings: vi.fn((date: string) => (date === DATE_A ? first.promise : second.promise)),
      createBooking: vi.fn(),
      updateBooking: vi.fn(),
      deleteBooking: vi.fn(),
    };

    const { result, stop } = runWithScope(() =>
      useBookings({ api, initialDate: DATE_A, now: ref(new Date(2026, 11, 22, 10, 0)) }),
    );

    result.selectedDate.value = DATE_B;
    await nextTick();

    const bookingB: Booking = {
      id: 'b',
      date: DATE_B,
      start: '10:00',
      end: '11:00',
      title: 'Day B',
    };
    second.resolve([bookingB]);
    await flushPromises();
    expect(result.bookings.value).toEqual([bookingB]);

    const bookingA: Booking = {
      id: 'a',
      date: DATE_A,
      start: '09:00',
      end: '10:00',
      title: 'Day A',
    };
    first.resolve([bookingA]);
    await flushPromises();
    expect(result.bookings.value).toEqual([bookingB]);

    stop();
  });

  it('sets conflictState and refreshes schedule on 409 Conflict during create', async () => {
    const rivalBooking: Booking = {
      id: 'rival',
      date: DATE_A,
      start: '12:00',
      end: '13:00',
      title: 'Teammate sync',
    };

    const api: BookingApiClient = {
      getBookings: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([rivalBooking]),
      createBooking: vi.fn().mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: 'CONFLICT',
          message: 'Overlaps with "Teammate sync" (12:00–13:00).',
          conflictingBooking: rivalBooking,
        }),
      ),
      updateBooking: vi.fn(),
      deleteBooking: vi.fn(),
    };

    const { result, stop } = runWithScope(() =>
      useBookings({ api, initialDate: DATE_A, now: ref(new Date(2026, 11, 22, 10, 0)) }),
    );
    await flushPromises();

    const outcome = await result.createBooking({
      date: DATE_A,
      start: '12:00',
      end: '13:00',
      title: 'Client call',
    });

    expect(outcome).toEqual({ ok: false, conflict: true });
    expect(result.conflictState.value?.conflictingBooking).toEqual(rivalBooking);
    expect(result.bookings.value).toEqual([rivalBooking]);

    stop();
  });

  it('removes stale booking cleanly when delete returns 404 NOT_FOUND', async () => {
    const existing: Booking = { id: 'gone', date: DATE_A, start: '11:00', end: '12:00' };
    const api: BookingApiClient = {
      getBookings: vi.fn().mockResolvedValueOnce([existing]),
      createBooking: vi.fn(),
      updateBooking: vi.fn(),
      deleteBooking: vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Already deleted.' }),
        ),
    };

    const { result, stop } = runWithScope(() =>
      useBookings({ api, initialDate: DATE_A, now: ref(new Date(2026, 11, 22, 10, 0)) }),
    );
    await flushPromises();
    expect(result.bookings.value).toHaveLength(1);

    const ok = await result.deleteBooking('gone');
    expect(ok).toBe(true);
    expect(result.bookings.value).toHaveLength(0);

    stop();
  });
});
