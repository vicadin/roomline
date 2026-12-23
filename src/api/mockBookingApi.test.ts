import { describe, expect, it } from 'vitest';
import { createMockBookingApi } from './mockBookingApi';
import { ApiError } from './types';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const FIXED_NOW = new Date(2026, 11, 22, 9, 0, 0);
const TOMORROW = '2026-12-23';

describe('createMockBookingApi', () => {
  it('supports create, read, update, and delete with persistence', async () => {
    const storage = createMemoryStorage();
    const api = createMockBookingApi({
      latencyMs: 0,
      now: () => FIXED_NOW,
      storage,
      seedIfEmpty: false,
    });

    const created = await api.createBooking({
      date: TOMORROW,
      start: '10:00',
      end: '11:00',
      title: '  Design sync  ',
    });

    expect(created.title).toBe('Design sync');
    expect(await api.getBookings(TOMORROW)).toHaveLength(1);

    const next = await api.createBooking({
      date: TOMORROW,
      start: '11:00',
      end: '12:00',
    });
    expect(await api.getBookings(TOMORROW)).toHaveLength(2);

    const updated = await api.updateBooking(created.id, { title: 'Updated sync' });
    expect(updated.title).toBe('Updated sync');

    const reloadedApi = createMockBookingApi({
      latencyMs: 0,
      now: () => FIXED_NOW,
      storage,
      seedIfEmpty: false,
    });
    expect(await reloadedApi.getBookings(TOMORROW)).toHaveLength(2);

    await api.deleteBooking(next.id);
    expect(await api.getBookings(TOMORROW)).toHaveLength(1);
  });

  it('returns 400 VALIDATION_ERROR for invalid duration', async () => {
    const api = createMockBookingApi({
      latencyMs: 0,
      now: () => FIXED_NOW,
      storage: null,
      seedIfEmpty: false,
    });

    try {
      await api.createBooking({ date: TOMORROW, start: '10:00', end: '12:30' });
      expect.unreachable('Expected ApiError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(400);
      expect((err as ApiError).code).toBe('VALIDATION_ERROR');
    }
  });

  it('returns 409 CONFLICT on overlapping create and simulated concurrent booking', async () => {
    const api = createMockBookingApi({
      latencyMs: 0,
      now: () => FIXED_NOW,
      storage: null,
      seedIfEmpty: false,
    });

    const injected = await api.simulateConcurrentBooking?.(TOMORROW, '14:00', '15:00');
    expect(injected?.start).toBe('14:00');

    try {
      await api.createBooking({
        date: TOMORROW,
        start: '14:30',
        end: '15:30',
        title: 'User draft',
      });
      expect.unreachable('Expected 409 conflict');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(409);
      expect(apiErr.code).toBe('CONFLICT');
      expect(apiErr.conflictingBooking?.id).toBe(injected?.id);
    }
  });

  it('returns 404 NOT_FOUND when updating or deleting a missing booking', async () => {
    const api = createMockBookingApi({
      latencyMs: 0,
      now: () => FIXED_NOW,
      storage: null,
      seedIfEmpty: false,
    });

    await expect(api.updateBooking('missing', { title: 'Nope' })).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    await expect(api.deleteBooking('missing')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });
});
