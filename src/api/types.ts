import type { Booking, BookingInput, BookingUpdateInput } from '@/model/booking';
import type { ValidationIssue } from '@/model/validation';

export type ApiErrorCode = 'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'NETWORK_ERROR';

export interface ApiErrorOptions {
  status: number;
  code: ApiErrorCode;
  message: string;
  issues?: ValidationIssue[];
  conflictingBooking?: Booking;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly issues: ValidationIssue[];
  readonly conflictingBooking?: Booking;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.issues = options.issues ?? [];
    this.conflictingBooking = options.conflictingBooking;
  }
}

/**
 * Contract mirroring a real REST backend:
 *   GET    /api/bookings?date=YYYY-MM-DD
 *   POST   /api/bookings
 *   PATCH  /api/bookings/:id
 *   DELETE /api/bookings/:id
 */
export interface BookingApiClient {
  getBookings(date: string): Promise<Booking[]>;
  createBooking(input: BookingInput): Promise<Booking>;
  updateBooking(id: string, patch: BookingUpdateInput): Promise<Booking>;
  deleteBooking(id: string): Promise<void>;
  simulateConcurrentBooking?(
    date: string,
    preferredStart: string,
    preferredEnd: string,
  ): Promise<Booking | null>;
}
