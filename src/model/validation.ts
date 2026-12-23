import {
  formatLocalDate,
  formatMinutesToTime,
  getMinutesOfDay,
  isValidDateString,
  parseTimeToMinutes,
} from '@/utils/dateTime';
import type { Booking, BookingInput } from './booking';
import {
  MAX_DURATION_MINUTES,
  MAX_TITLE_LENGTH,
  MIN_DURATION_MINUTES,
  SLOT_STEP_MINUTES,
  WORKDAY_END,
  WORKDAY_END_MINUTES,
  WORKDAY_START,
  WORKDAY_START_MINUTES,
} from './constants';

export type ValidationErrorCode =
  | 'INVALID_DATE'
  | 'PAST_DATE'
  | 'INVALID_TIME'
  | 'OUTSIDE_HOURS'
  | 'INVALID_ORDER'
  | 'MIN_DURATION'
  | 'MAX_DURATION'
  | 'PAST_TIME'
  | 'OVERLAP'
  | 'TITLE_TOO_LONG';

export type ValidationField = 'date' | 'start' | 'end' | 'title' | 'form';

export interface ValidationIssue {
  code: ValidationErrorCode;
  field: ValidationField;
  message: string;
  conflictingBooking?: Booking;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  conflictingBooking?: Booking;
}

export interface ValidateBookingOptions {
  existingBookings: Booking[];
  excludeId?: string;
  originalBooking?: Booking;
  now?: Date;
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && endA > startB;
}

export function isPastDate(dateStr: string, now: Date = new Date()): boolean {
  if (!isValidDateString(dateStr)) return false;
  return dateStr < formatLocalDate(now);
}

export function isPastSlot(dateStr: string, timeStr: string, now: Date = new Date()): boolean {
  const todayStr = formatLocalDate(now);
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;
  const minutes = parseTimeToMinutes(timeStr);
  if (!Number.isFinite(minutes)) return false;
  return minutes < getMinutesOfDay(now);
}

export function findConflictingBooking(
  candidate: Pick<BookingInput, 'date' | 'start' | 'end'>,
  existingBookings: Booking[],
  excludeId?: string,
): Booking | undefined {
  const start = parseTimeToMinutes(candidate.start);
  const end = parseTimeToMinutes(candidate.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
    return undefined;
  }

  return existingBookings.find((booking) => {
    if (booking.id === excludeId) return false;
    if (booking.date !== candidate.date) return false;
    const otherStart = parseTimeToMinutes(booking.start);
    const otherEnd = parseTimeToMinutes(booking.end);
    if (!Number.isFinite(otherStart) || !Number.isFinite(otherEnd)) return false;
    return intervalsOverlap(start, end, otherStart, otherEnd);
  });
}

export function validateBooking(
  input: BookingInput,
  options: ValidateBookingOptions,
): ValidationResult {
  const { existingBookings, excludeId, originalBooking, now = new Date() } = options;
  const issues: ValidationIssue[] = [];
  const todayStr = formatLocalDate(now);
  const nowMinutes = getMinutesOfDay(now);

  if (!isValidDateString(input.date)) {
    issues.push({
      code: 'INVALID_DATE',
      field: 'date',
      message: 'Choose a valid calendar date.',
    });
    return { valid: false, issues };
  }

  const trimmedTitle = input.title?.trim() ?? '';
  if (trimmedTitle.length > MAX_TITLE_LENGTH) {
    issues.push({
      code: 'TITLE_TOO_LONG',
      field: 'title',
      message: `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`,
    });
  }

  const isEditing = Boolean(excludeId && originalBooking);
  const dateChanged = !isEditing || originalBooking?.date !== input.date;

  if (input.date < todayStr && (!isEditing || dateChanged)) {
    issues.push({
      code: 'PAST_DATE',
      field: 'date',
      message: 'Bookings cannot be created for past dates.',
    });
  }

  const startMin = parseTimeToMinutes(input.start);
  const endMin = parseTimeToMinutes(input.end);

  if (!Number.isFinite(startMin)) {
    issues.push({
      code: 'INVALID_TIME',
      field: 'start',
      message: 'Select a valid start time.',
    });
  }

  if (!Number.isFinite(endMin)) {
    issues.push({
      code: 'INVALID_TIME',
      field: 'end',
      message: 'Select a valid end time.',
    });
  }

  if (!Number.isFinite(startMin) || !Number.isFinite(endMin)) {
    return { valid: false, issues };
  }

  if (startMin < WORKDAY_START_MINUTES || startMin > WORKDAY_END_MINUTES) {
    issues.push({
      code: 'OUTSIDE_HOURS',
      field: 'start',
      message: `Start time must be within working hours (${WORKDAY_START}–${WORKDAY_END}).`,
    });
  }

  if (endMin < WORKDAY_START_MINUTES || endMin > WORKDAY_END_MINUTES) {
    issues.push({
      code: 'OUTSIDE_HOURS',
      field: 'end',
      message: `End time must be within working hours (${WORKDAY_START}–${WORKDAY_END}).`,
    });
  }

  if (startMin >= endMin) {
    issues.push({
      code: 'INVALID_ORDER',
      field: 'end',
      message: 'End time must be later than start time.',
    });
  } else {
    const duration = endMin - startMin;
    if (duration < MIN_DURATION_MINUTES) {
      issues.push({
        code: 'MIN_DURATION',
        field: 'end',
        message: 'Minimum booking duration is 30 minutes.',
      });
    } else if (duration > MAX_DURATION_MINUTES) {
      issues.push({
        code: 'MAX_DURATION',
        field: 'end',
        message: 'Maximum booking duration is 2 hours.',
      });
    }
  }

  const startChanged = !isEditing || originalBooking?.start !== input.start || dateChanged;
  const endChanged = !isEditing || originalBooking?.end !== input.end || dateChanged;

  if (input.date === todayStr && startMin < nowMinutes && (!isEditing || startChanged)) {
    issues.push({
      code: 'PAST_TIME',
      field: 'start',
      message: `Start time has already passed (now ${formatMinutesToTime(nowMinutes)}).`,
    });
  } else if (input.date === todayStr && endMin <= nowMinutes && isEditing && endChanged) {
    issues.push({
      code: 'PAST_TIME',
      field: 'end',
      message: 'End time must be in the future.',
    });
  }

  const conflictingBooking = findConflictingBooking(input, existingBookings, excludeId);
  if (conflictingBooking) {
    const label = conflictingBooking.title ? `"${conflictingBooking.title}"` : 'another booking';
    issues.push({
      code: 'OVERLAP',
      field: 'form',
      message: `Overlaps with ${label} (${conflictingBooking.start}–${conflictingBooking.end}).`,
      conflictingBooking,
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    conflictingBooking,
  };
}

export interface FindAvailableSlotOptions {
  fromMinutes?: number;
  durations: readonly number[];
  excludeId?: string;
  now?: Date;
}

export function findFirstAvailableSlot(
  dateStr: string,
  existingBookings: Booking[],
  options: FindAvailableSlotOptions,
): { start: string; end: string } | null {
  const fromMinutes = Math.max(WORKDAY_START_MINUTES, options.fromMinutes ?? WORKDAY_START_MINUTES);

  for (const duration of options.durations) {
    for (let s = fromMinutes; s + duration <= WORKDAY_END_MINUTES; s += SLOT_STEP_MINUTES) {
      const start = formatMinutesToTime(s);
      const end = formatMinutesToTime(s + duration);
      if (options.now && isPastSlot(dateStr, start, options.now)) continue;
      if (
        !findConflictingBooking({ date: dateStr, start, end }, existingBookings, options.excludeId)
      ) {
        return { start, end };
      }
    }
  }

  return null;
}

export function suggestNextAvailableSlot(
  dateStr: string,
  existingBookings: Booking[],
  now: Date = new Date(),
  preferredDuration = 60,
): { start: string; end: string } {
  const todayStr = formatLocalDate(now);
  let earliest = WORKDAY_START_MINUTES;

  if (dateStr === todayStr) {
    const roundedUp = Math.ceil(getMinutesOfDay(now) / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
    earliest = Math.max(WORKDAY_START_MINUTES, roundedUp);
  }

  const found = findFirstAvailableSlot(dateStr, existingBookings, {
    fromMinutes: earliest,
    durations: [preferredDuration, MIN_DURATION_MINUTES],
  });
  if (found) return found;

  const fallbackStart = Math.min(earliest, WORKDAY_END_MINUTES - MIN_DURATION_MINUTES);
  const fallbackEnd = Math.min(fallbackStart + preferredDuration, WORKDAY_END_MINUTES);
  return {
    start: formatMinutesToTime(Math.max(WORKDAY_START_MINUTES, fallbackStart)),
    end: formatMinutesToTime(Math.max(WORKDAY_START_MINUTES + MIN_DURATION_MINUTES, fallbackEnd)),
  };
}
