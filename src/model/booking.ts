import { formatMinutesToTime, parseTimeToMinutes } from '@/utils/dateTime';
import {
  MIN_DURATION_MINUTES,
  SLOT_STEP_MINUTES,
  WORKDAY_END_MINUTES,
  WORKDAY_START_MINUTES,
} from './constants';

export interface Booking {
  id: string;
  date: string; // YYYY-MM-DD (local date)
  start: string; // HH:mm
  end: string; // HH:mm
  title?: string;
}

export interface BookingInput {
  date: string;
  start: string;
  end: string;
  title?: string;
}

export type BookingUpdateInput = Partial<Omit<BookingInput, 'date'>> & {
  date?: string;
};

export function formatPresetLabel(minutes: number): string {
  if (minutes === 30) return '30m';
  if (minutes === 60) return '1h';
  if (minutes === 90) return '1.5h';
  if (minutes === 120) return '2h';
  return `${minutes}m`;
}

export function getStartTimeOptions(): string[] {
  const options: string[] = [];
  for (
    let m = WORKDAY_START_MINUTES;
    m <= WORKDAY_END_MINUTES - MIN_DURATION_MINUTES;
    m += SLOT_STEP_MINUTES
  ) {
    options.push(formatMinutesToTime(m));
  }
  return options;
}

export function getEndTimeOptions(): string[] {
  const options: string[] = [];
  for (
    let m = WORKDAY_START_MINUTES + MIN_DURATION_MINUTES;
    m <= WORKDAY_END_MINUTES;
    m += SLOT_STEP_MINUTES
  ) {
    options.push(formatMinutesToTime(m));
  }
  return options;
}

export function sortBookings(bookings: Booking[]): Booking[] {
  return [...bookings].sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    const startDiff = parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start);
    if (startDiff !== 0) return startDiff;
    return parseTimeToMinutes(a.end) - parseTimeToMinutes(b.end);
  });
}

export function getTotalBookedMinutes(bookings: Booking[]): number {
  return bookings.reduce((total, b) => {
    const s = parseTimeToMinutes(b.start);
    const e = parseTimeToMinutes(b.end);
    return Number.isFinite(s) && Number.isFinite(e) && e > s ? total + (e - s) : total;
  }, 0);
}
