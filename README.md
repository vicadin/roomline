# Roomline

Minimalist meeting room booking interface for a `09:00-18:00` working day. Built with **Vue 3**, **TypeScript**, and **Tailwind CSS**.

- Live demo: <https://vicadin.github.io/roomline/>
- AI collaboration log: [`AI_DIALOG.md`](./AI_DIALOG.md)

## Quick Start

```bash
npm install
npm run dev
```

### Scripts

- `npm run dev` - start dev server
- `npm run build` - build for production (`dist/`)
- `npm run preview` - preview production build
- `npm run format` / `npm run format:check` - Prettier formatting
- `npm run test` - run unit tests (Vitest)

## What Is Implemented

- Date navigation (prev/next day, date picker, `Today` button).
- Interactive `09:00-18:00` day timeline with 30-minute slots, past-slot hatching, current-time line, and draft preview (shown only after interacting with the form or selecting a slot).
- Create, edit, and delete bookings (inline delete confirmation, no `window.confirm`).
- All 8 business rules enforced both client-side and in the mock API:
  1. Within working hours (`09:00-18:00`).
  2. `start < end`.
  3. Minimum duration: `30 min`.
  4. Maximum duration: `2 hrs`.
  5. No overlaps (touching boundaries like `10:00-11:00` and `11:00-12:00` are valid).
  6. Past dates are read-only for creation; elapsed slots today are disabled.
  7. Editing excludes the current booking from self-conflict checks.
  8. Server `409 Conflict` shows a clear banner, refreshes the schedule, preserves form input, and suggests the next free slot.
- UI states: skeleton loading, empty state, error retry, submitting/deleting spinners, and `aria-live` toast notifications.
- Swappable API layer (`src/api/index.ts`) backed by a `localStorage` mock server with simulated latency (`400`, `404`, `409`).
- GitHub Actions workflow (`.github/workflows/deploy.yml`) for GitHub Pages deployment.

### Testing `409 Conflict` manually

1. Select today (with a future open slot) or tomorrow.
2. Enter a title and pick an available slot.
3. Click **Simulate conflict** in the toolbar to inject a hidden concurrent booking on the mock server.
4. Click **Book slot** — the mock server returns `409`, refreshes the timeline, and keeps your typed data intact.

## Unit Tests

Run all unit tests with `npm run test` (Vitest, 22 tests total):

- `src/model/validation.test.ts` — business rules (`09:00–18:00`, min/max duration, overlaps, touching boundaries, past slots, self-exclusion on edit).
- `src/api/mockBookingApi.test.ts` — CRUD persistence, validation (`400`), `404`, and `409 Conflict` handling in the mock API.
- `src/composables/useBookings.test.ts` — stale-response race guard when switching dates quickly, `409` refresh, and graceful `404` delete.

## Project Structure

```text
src/
├── utils/        # Date/time helpers (dateTime.ts)
├── model/        # Constants, Booking types, validation rules
├── api/          # BookingApiClient contract + localStorage mock server
├── composables/  # useBookings, useBookingForm, useClock
└── components/   # AppHeader, ScheduleToolbar, DayTimeline, BookingForm, ToastNotification
```

To connect a real backend, replace `createMockBookingApi()` in `src/api/index.ts` with a `fetch` implementation matching `BookingApiClient`.

## Key Trade-Offs & What Was Left Out

- **Mock API adapter vs. MSW/Express**: chosen so the app deploys cleanly to static GitHub Pages with no backend or Service Worker base-path issues.
- **No Pinia**: a focused composable (`useBookings`) keeps state simple for a single resource.
- **Out of scope**: multi-room switcher, authentication, recurring bookings, drag-to-resize on the timeline, and multi-timezone support.

## Time Spent

~5 hours (planning, UI & timeline, mock API, `409` recovery, accessibility & polish, CI workflow, tests, docs).
