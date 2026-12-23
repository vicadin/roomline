import { createMockBookingApi } from './mockBookingApi';
import type { BookingApiClient } from './types';

/* replace createMockBookingApi() with an fetch client to connect a real backend */
export const bookingApi: BookingApiClient = createMockBookingApi();

export { ApiError } from './types';
export type { BookingApiClient, ApiErrorCode } from './types';
