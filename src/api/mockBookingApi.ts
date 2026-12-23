import {
  sortBookings,
  type Booking,
  type BookingInput,
  type BookingUpdateInput,
} from '@/model/booking';
import { MIN_DURATION_MINUTES } from '@/model/constants';
import {
  findConflictingBooking,
  findFirstAvailableSlot,
  validateBooking,
} from '@/model/validation';
import { formatLocalDate, shiftDate } from '@/utils/dateTime';
import { ApiError, type BookingApiClient } from './types';

const STORAGE_KEY = 'roomline.bookings.v1';

export interface MockBookingApiOptions {
  latencyMs?: number;
  now?: () => Date;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  seedIfEmpty?: boolean;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildBookingRecord(id: string, input: BookingInput): Booking {
  const trimmedTitle = input.title?.trim();
  return {
    id,
    date: input.date,
    start: input.start,
    end: input.end,
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
  };
}

function buildSeedBookings(today: Date): Booking[] {
  const todayStr = formatLocalDate(today);
  const tomorrowStr = shiftDate(todayStr, 1);
  return [
    {
      id: 'seed-1',
      date: todayStr,
      start: '09:30',
      end: '10:30',
      title: 'Product sync',
    },
    {
      id: 'seed-2',
      date: todayStr,
      start: '11:00',
      end: '12:30',
      title: 'Design system review',
    },
    {
      id: 'seed-3',
      date: todayStr,
      start: '14:00',
      end: '15:00',
      title: 'Frontend pairing session',
    },
    {
      id: 'seed-4',
      date: tomorrowStr,
      start: '10:00',
      end: '11:00',
      title: 'Sprint planning',
    },
    {
      id: 'seed-5',
      date: tomorrowStr,
      start: '15:00',
      end: '16:30',
      title: 'Architecture walkthrough',
    },
  ];
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getDefaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors in restricted environments
  }
  return null;
}

export function createMockBookingApi(options: MockBookingApiOptions = {}): BookingApiClient {
  const latencyMs = options.latencyMs ?? 280;
  const now = options.now ?? (() => new Date());
  const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
  const seedIfEmpty = options.seedIfEmpty ?? true;

  let memoryStore: Booking[] | null = null;

  function loadStore(): Booking[] {
    if (storage) {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed as Booking[];
          }
        }
      } catch {
        // fallback to seed
      }
    } else if (memoryStore) {
      return memoryStore;
    }

    const initial = seedIfEmpty ? buildSeedBookings(now()) : [];
    saveStore(initial);
    return initial;
  }

  function saveStore(items: Booking[]): void {
    memoryStore = items;
    if (storage) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(items));
      } catch {
        // keep in-memory state if quota is exceeded
      }
    }
  }

  function throwForValidationIssues(result: ReturnType<typeof validateBooking>): never {
    const overlapIssue = result.issues.find((i) => i.code === 'OVERLAP');
    if (overlapIssue) {
      throw new ApiError({
        status: 409,
        code: 'CONFLICT',
        message: overlapIssue.message,
        issues: result.issues,
        conflictingBooking: overlapIssue.conflictingBooking,
      });
    }

    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: result.issues[0]?.message ?? 'Invalid booking details.',
      issues: result.issues,
    });
  }

  return {
    async getBookings(date: string): Promise<Booking[]> {
      await delay(latencyMs);
      const items = loadStore().filter((b) => b.date === date);
      return sortBookings(items).map((b) => ({ ...b }));
    },

    async createBooking(input: BookingInput): Promise<Booking> {
      await delay(latencyMs + 80);
      const items = loadStore();
      const validation = validateBooking(input, {
        existingBookings: items,
        now: now(),
      });

      if (!validation.valid) {
        throwForValidationIssues(validation);
      }

      const created = buildBookingRecord(createId(), input);
      saveStore([...items, created]);
      return { ...created };
    },

    async updateBooking(id: string, patch: BookingUpdateInput): Promise<Booking> {
      await delay(latencyMs + 80);
      const items = loadStore();
      const index = items.findIndex((b) => b.id === id);

      if (index === -1) {
        throw new ApiError({
          status: 404,
          code: 'NOT_FOUND',
          message: 'This booking no longer exists on the server.',
        });
      }

      const existing = items[index];
      const nextInput: BookingInput = {
        date: patch.date ?? existing.date,
        start: patch.start ?? existing.start,
        end: patch.end ?? existing.end,
        title: patch.title !== undefined ? patch.title : existing.title,
      };

      const validation = validateBooking(nextInput, {
        existingBookings: items,
        excludeId: id,
        originalBooking: existing,
        now: now(),
      });

      if (!validation.valid) {
        throwForValidationIssues(validation);
      }

      const updated = buildBookingRecord(existing.id, nextInput);
      const nextStore = [...items];
      nextStore[index] = updated;
      saveStore(nextStore);
      return { ...updated };
    },

    async deleteBooking(id: string): Promise<void> {
      await delay(latencyMs);
      const items = loadStore();
      const exists = items.some((b) => b.id === id);
      if (!exists) {
        throw new ApiError({
          status: 404,
          code: 'NOT_FOUND',
          message: 'This booking was already deleted.',
        });
      }
      saveStore(items.filter((b) => b.id !== id));
    },

    async simulateConcurrentBooking(
      date: string,
      preferredStart: string,
      preferredEnd: string,
    ): Promise<Booking | null> {
      await delay(100);
      const items = loadStore();

      // Prefer the exact slot the user is about to submit so the next save triggers a real 409.
      const preferredConflict = findConflictingBooking(
        { date, start: preferredStart, end: preferredEnd },
        items,
      );

      let targetStart = preferredStart;
      let targetEnd = preferredEnd;

      if (preferredConflict || targetStart >= targetEnd) {
        const fallback = findFirstAvailableSlot(date, items, {
          durations: [60, MIN_DURATION_MINUTES],
        });
        if (!fallback) return null;
        targetStart = fallback.start;
        targetEnd = fallback.end;
      }

      const injected: Booking = {
        id: createId(),
        date,
        start: targetStart,
        end: targetEnd,
        title: 'Teammate quick sync',
      };

      saveStore([...items, injected]);
      return { ...injected };
    },
  };
}
