import { describe, expect, it } from 'vitest';
import type { Booking } from './booking';
import {
  findConflictingBooking,
  intervalsOverlap,
  suggestNextAvailableSlot,
  validateBooking,
} from './validation';

// local reference clock - Tuesday, Dec 22, 2026 at 10:15
const NOW = new Date(2026, 11, 22, 10, 15, 0);
const TODAY = '2026-12-22';
const TOMORROW = '2026-12-23';
const YESTERDAY = '2026-12-21';

const existing: Booking[] = [
  { id: 'b1', date: TOMORROW, start: '10:00', end: '11:00', title: 'Standup' },
  { id: 'b2', date: TOMORROW, start: '13:00', end: '14:30', title: 'Design review' },
  { id: 'b3', date: TODAY, start: '09:30', end: '10:30', title: 'Ongoing sync' },
];

describe('intervalsOverlap', () => {
  it('allows touching boundaries (10:00–11:00 and 11:00–12:00)', () => {
    expect(intervalsOverlap(600, 660, 660, 720)).toBe(false);
    expect(intervalsOverlap(660, 720, 600, 660)).toBe(false);
  });

  it('detects partial, full, and identical overlaps', () => {
    expect(intervalsOverlap(600, 690, 660, 720)).toBe(true);
    expect(intervalsOverlap(600, 720, 630, 660)).toBe(true);
    expect(intervalsOverlap(600, 660, 600, 660)).toBe(true);
  });
});

describe('validateBooking', () => {
  it('accepts a valid future booking within working hours', () => {
    const result = validateBooking(
      { date: TOMORROW, start: '11:00', end: '12:00', title: 'Planning' },
      { existingBookings: existing, now: NOW },
    );
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('allows back-to-back bookings touching at both edges', () => {
    const before = validateBooking(
      { date: TOMORROW, start: '09:00', end: '10:00' },
      { existingBookings: existing, now: NOW },
    );
    const after = validateBooking(
      { date: TOMORROW, start: '11:00', end: '13:00' },
      { existingBookings: existing, now: NOW },
    );
    expect(before.valid).toBe(true);
    expect(after.valid).toBe(true);
  });

  it('rejects start and end outside 09:00–18:00', () => {
    const early = validateBooking(
      { date: TOMORROW, start: '08:30', end: '09:30' },
      { existingBookings: existing, now: NOW },
    );
    const late = validateBooking(
      { date: TOMORROW, start: '17:30', end: '18:30' },
      { existingBookings: existing, now: NOW },
    );
    expect(early.issues.some((i) => i.code === 'OUTSIDE_HOURS')).toBe(true);
    expect(late.issues.some((i) => i.code === 'OUTSIDE_HOURS')).toBe(true);
  });

  it('rejects start >= end', () => {
    const equal = validateBooking(
      { date: TOMORROW, start: '15:00', end: '15:00' },
      { existingBookings: existing, now: NOW },
    );
    const reversed = validateBooking(
      { date: TOMORROW, start: '16:00', end: '15:00' },
      { existingBookings: existing, now: NOW },
    );
    expect(equal.issues.some((i) => i.code === 'INVALID_ORDER')).toBe(true);
    expect(reversed.issues.some((i) => i.code === 'INVALID_ORDER')).toBe(true);
  });

  it('enforces minimum 30-minute and maximum 2-hour durations', () => {
    const tooShort = validateBooking(
      { date: TOMORROW, start: '15:00', end: '15:15' },
      { existingBookings: existing, now: NOW },
    );
    const minOk = validateBooking(
      { date: TOMORROW, start: '15:00', end: '15:30' },
      { existingBookings: existing, now: NOW },
    );
    const maxOk = validateBooking(
      { date: TOMORROW, start: '15:00', end: '17:00' },
      { existingBookings: existing, now: NOW },
    );
    const tooLong = validateBooking(
      { date: TOMORROW, start: '15:00', end: '17:30' },
      { existingBookings: existing, now: NOW },
    );
    expect(tooShort.issues.some((i) => i.code === 'MIN_DURATION')).toBe(true);
    expect(minOk.valid).toBe(true);
    expect(maxOk.valid).toBe(true);
    expect(tooLong.issues.some((i) => i.code === 'MAX_DURATION')).toBe(true);
  });

  it('rejects overlapping bookings and reports the conflicting booking', () => {
    const result = validateBooking(
      { date: TOMORROW, start: '10:30', end: '11:30' },
      { existingBookings: existing, now: NOW },
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.code === 'OVERLAP')).toBe(true);
    expect(result.conflictingBooking?.id).toBe('b1');
  });

  it('rejects creating bookings on past dates and past times today', () => {
    const pastDate = validateBooking(
      { date: YESTERDAY, start: '14:00', end: '15:00' },
      { existingBookings: existing, now: NOW },
    );
    const pastSlot = validateBooking(
      { date: TODAY, start: '10:00', end: '11:00' },
      { existingBookings: [], now: NOW },
    );
    const upcomingSlot = validateBooking(
      { date: TODAY, start: '10:30', end: '11:30' },
      { existingBookings: existing, now: NOW },
    );
    expect(pastDate.issues.some((i) => i.code === 'PAST_DATE')).toBe(true);
    expect(pastSlot.issues.some((i) => i.code === 'PAST_TIME')).toBe(true);
    expect(upcomingSlot.valid).toBe(true);
  });

  it('does not conflict with itself when editing an existing booking', () => {
    const sameRange = validateBooking(
      { date: TOMORROW, start: '10:00', end: '11:00', title: 'Renamed standup' },
      {
        existingBookings: existing,
        excludeId: 'b1',
        originalBooking: existing[0],
        now: NOW,
      },
    );
    const shifted = validateBooking(
      { date: TOMORROW, start: '10:30', end: '12:00', title: 'Extended standup' },
      {
        existingBookings: existing,
        excludeId: 'b1',
        originalBooking: existing[0],
        now: NOW,
      },
    );
    const hitsOther = validateBooking(
      { date: TOMORROW, start: '12:30', end: '13:30' },
      {
        existingBookings: existing,
        excludeId: 'b1',
        originalBooking: existing[0],
        now: NOW,
      },
    );
    expect(sameRange.valid).toBe(true);
    expect(shifted.valid).toBe(true);
    expect(hitsOther.conflictingBooking?.id).toBe('b2');
  });

  it('allows renaming an already-started meeting without moving its start time', () => {
    const result = validateBooking(
      { date: TODAY, start: '09:30', end: '10:30', title: 'Updated title' },
      {
        existingBookings: existing,
        excludeId: 'b3',
        originalBooking: existing[2],
        now: NOW,
      },
    );
    expect(result.valid).toBe(true);
  });

  it('rejects titles longer than 80 characters', () => {
    const result = validateBooking(
      { date: TOMORROW, start: '15:00', end: '16:00', title: 'A'.repeat(81) },
      { existingBookings: existing, now: NOW },
    );
    expect(result.issues.some((i) => i.code === 'TITLE_TOO_LONG')).toBe(true);
  });
});

describe('findConflictingBooking & suggestNextAvailableSlot', () => {
  it('ignores bookings on different dates', () => {
    expect(
      findConflictingBooking({ date: TODAY, start: '10:00', end: '11:00' }, [existing[0]]),
    ).toBeUndefined();
  });

  it('suggests the next open 1-hour slot after current time rounded up to 30m', () => {
    const slot = suggestNextAvailableSlot(TODAY, existing, NOW, 60);
    expect(slot).toEqual({ start: '10:30', end: '11:30' });
  });

  it('skips occupied slots on a future date', () => {
    const slot = suggestNextAvailableSlot(
      TOMORROW,
      [{ id: 'x', date: TOMORROW, start: '09:00', end: '10:00' }],
      NOW,
      60,
    );
    expect(slot).toEqual({ start: '10:00', end: '11:00' });
  });
});
