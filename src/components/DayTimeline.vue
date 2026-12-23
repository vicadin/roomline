<script setup lang="ts">
import { computed } from 'vue';
import { AlertCircle, CalendarPlus, RefreshCw } from '@lucide/vue';
import type { Booking } from '@/model/booking';
import { SLOT_STEP_MINUTES, WORKDAY_END_MINUTES, WORKDAY_START_MINUTES } from '@/model/constants';
import { intervalsOverlap, isPastSlot } from '@/model/validation';
import {
  formatDuration,
  formatLocalDate,
  formatMinutesToTime,
  getMinutesOfDay,
  parseTimeToMinutes,
} from '@/utils/dateTime';

const SLOT_HEIGHT = 44; // px per 30-minute slot
const TOTAL_SLOTS = (WORKDAY_END_MINUTES - WORKDAY_START_MINUTES) / SLOT_STEP_MINUTES;
const GRID_HEIGHT = TOTAL_SLOTS * SLOT_HEIGHT;

const props = defineProps<{
  selectedDate: string;
  bookings: Booking[];
  selectedBookingId: string | null;
  draftStart: string;
  draftEnd: string;
  draftTitle: string;
  draftInvalid: boolean;
  showDraftPreview: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  loadError: string | null;
  isPastDay: boolean;
  now: Date;
}>();

const emit = defineEmits<{
  (e: 'select-slot', start: string): void;
  (e: 'select-booking', booking: Booking): void;
  (e: 'retry'): void;
}>();

function getBlockMetrics(startMin: number, endMin: number): { top: number; height: number } {
  const clampedStart = Math.max(WORKDAY_START_MINUTES, startMin);
  const clampedEnd = Math.min(WORKDAY_END_MINUTES, endMin);
  const rawTop = ((clampedStart - WORKDAY_START_MINUTES) / SLOT_STEP_MINUTES) * SLOT_HEIGHT;
  const rawHeight = ((clampedEnd - clampedStart) / SLOT_STEP_MINUTES) * SLOT_HEIGHT;
  return {
    top: rawTop + 2,
    height: Math.max(rawHeight - 4, 28),
  };
}

const slots = computed(() => {
  const list: Array<{
    time: string;
    minutes: number;
    isHour: boolean;
    isPast: boolean;
    isCovered: boolean;
  }> = [];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const minutes = WORKDAY_START_MINUTES + i * SLOT_STEP_MINUTES;
    const slotEnd = minutes + SLOT_STEP_MINUTES;
    const time = formatMinutesToTime(minutes);
    const isCovered = props.bookings.some((b) => {
      const bs = parseTimeToMinutes(b.start);
      const be = parseTimeToMinutes(b.end);
      return intervalsOverlap(minutes, slotEnd, bs, be);
    });
    list.push({
      time,
      minutes,
      isHour: minutes % 60 === 0,
      isPast: isPastSlot(props.selectedDate, time, props.now),
      isCovered,
    });
  }
  return list;
});

const isToday = computed(() => props.selectedDate === formatLocalDate(props.now));

const currentTimeOffset = computed<number | null>(() => {
  if (!isToday.value) return null;
  const nowMinutes = getMinutesOfDay(props.now);
  if (nowMinutes < WORKDAY_START_MINUTES || nowMinutes > WORKDAY_END_MINUTES) return null;
  return ((nowMinutes - WORKDAY_START_MINUTES) / SLOT_STEP_MINUTES) * SLOT_HEIGHT;
});

const currentTimeLabel = computed(() => formatMinutesToTime(getMinutesOfDay(props.now)));

const bookingBlocks = computed(() => {
  return props.bookings.map((booking) => {
    const startMin = parseTimeToMinutes(booking.start);
    const endMin = parseTimeToMinutes(booking.end);
    const durationMin = Math.max(0, endMin - startMin);
    const { top, height } = getBlockMetrics(startMin, endMin);
    const isPastBooking =
      props.isPastDay || (isToday.value && endMin <= getMinutesOfDay(props.now));
    return {
      booking,
      top,
      height,
      durationMin,
      isCompact: durationMin <= 30,
      isPastBooking,
      isSelected: booking.id === props.selectedBookingId,
    };
  });
});

const draftPreview = computed(() => {
  if (!props.showDraftPreview) return null;
  const startMin = parseTimeToMinutes(props.draftStart);
  const endMin = parseTimeToMinutes(props.draftEnd);
  if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || startMin >= endMin) {
    return null;
  }
  const clampedStart = Math.max(WORKDAY_START_MINUTES, startMin);
  const clampedEnd = Math.min(WORKDAY_END_MINUTES, endMin);
  if (clampedStart >= clampedEnd) return null;

  if (props.selectedBookingId) {
    const current = props.bookings.find((b) => b.id === props.selectedBookingId);
    if (current && current.start === props.draftStart && current.end === props.draftEnd) {
      return null;
    }
  }

  const { top, height } = getBlockMetrics(startMin, endMin);
  return {
    top,
    height,
    label: props.draftTitle.trim() || 'New booking',
    range: `${props.draftStart}–${props.draftEnd}`,
    duration: formatDuration(endMin - startMin),
    isCompact: endMin - startMin <= 30,
  };
});
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-line bg-surface">
    <!-- Subtle refreshing strip during background 409 sync -->
    <div
      v-if="isRefreshing"
      role="status"
      aria-live="polite"
      class="flex items-center gap-2 border-b border-accent-border bg-accent-soft px-4 py-2 text-xs font-medium text-accent"
    >
      <RefreshCw class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      Syncing latest schedule...
    </div>

    <div
      v-if="loadError && !isLoading"
      role="alert"
      class="flex flex-col items-center justify-center px-6 py-20 text-center"
    >
      <AlertCircle class="h-8 w-8 text-danger" aria-hidden="true" />
      <h3 class="mt-3 font-display text-base font-semibold text-ink">Unable to load schedule</h3>
      <p class="mt-1 max-w-sm text-sm text-ink-secondary">
        {{ loadError }}
      </p>
      <button
        type="button"
        class="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2"
        @click="emit('retry')"
      >
        <RefreshCw class="h-4 w-4" aria-hidden="true" />
        Retry
      </button>
    </div>

    <div v-else-if="isLoading" aria-busy="true" aria-label="Loading schedule" class="p-4 sm:p-5">
      <div class="space-y-3">
        <div v-for="row in 9" :key="row" class="flex items-center gap-4">
          <div class="h-4 w-12 shrink-0 animate-pulse rounded bg-subtle" />
          <div
            class="h-14 flex-1 animate-pulse rounded-lg"
            :class="row === 2 || row === 5 || row === 7 ? 'bg-slate-200/70' : 'bg-subtle/70'"
          />
        </div>
      </div>
    </div>

    <div v-else class="relative">
      <div
        v-if="bookings.length === 0"
        class="flex items-center justify-between gap-3 border-b border-line bg-subtle/40 px-4 py-2.5 text-sm text-ink-secondary sm:px-5"
      >
        <span class="flex items-center gap-2">
          <CalendarPlus class="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          <span v-if="isPastDay">No bookings were recorded on this past date.</span>
          <span v-else>No bookings for this date yet — select any open time slot to reserve.</span>
        </span>
      </div>

      <div class="overflow-x-auto">
        <div class="relative min-w-[360px] py-4 pl-16 pr-3 sm:pl-20 sm:pr-5">
          <div class="relative" :style="{ height: `${GRID_HEIGHT}px` }">
            <button
              v-for="(slot, idx) in slots"
              :key="slot.time"
              type="button"
              :disabled="slot.isPast || slot.isCovered"
              :aria-label="
                slot.isPast
                  ? `${slot.time} unavailable (in the past)`
                  : slot.isCovered
                    ? `${slot.time} already booked`
                    : `Book starting at ${slot.time}`
              "
              :data-slot="slot.time"
              class="group absolute inset-x-0 flex items-start border-t text-left transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
              :class="[
                slot.isHour ? 'border-line' : 'border-dashed border-line/70',
                slot.isPast
                  ? 'past-slot-hatch cursor-not-allowed'
                  : slot.isCovered
                    ? 'cursor-default'
                    : 'cursor-pointer hover:bg-accent-soft/60',
              ]"
              :style="{
                top: `${idx * SLOT_HEIGHT}px`,
                height: `${SLOT_HEIGHT}px`,
              }"
              @click="emit('select-slot', slot.time)"
            >
              <!-- Left time rail label -->
              <span
                class="pointer-events-none absolute -left-16 -top-2.5 w-14 pr-2.5 text-right font-mono text-xs tabular-nums sm:-left-20 sm:w-18"
                :class="slot.isHour ? 'font-medium text-ink-secondary' : 'text-ink-muted/65'"
              >
                {{ slot.isHour ? slot.time : ':30' }}
              </span>

              <span
                v-if="!slot.isPast && !slot.isCovered"
                class="pointer-events-none ml-3 mt-2 text-xs font-medium text-accent opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                + Book from {{ slot.time }}
              </span>
            </button>

            <div
              class="pointer-events-none absolute inset-x-0 border-t border-line"
              :style="{ top: `${GRID_HEIGHT}px` }"
            >
              <span
                class="absolute -left-16 -top-2.5 w-14 pr-2.5 text-right font-mono text-xs font-medium text-ink-secondary tabular-nums sm:-left-20 sm:w-18"
              >
                18:00
              </span>
            </div>

            <div
              v-if="draftPreview"
              aria-hidden="true"
              class="pointer-events-none absolute left-2 right-2 z-20 flex rounded-lg border border-dashed px-3 transition-all duration-150 sm:left-3 sm:right-3"
              :class="[
                draftInvalid
                  ? 'border-danger bg-danger-soft/90 text-danger'
                  : 'border-accent bg-accent-soft/85 text-accent',
                draftPreview.isCompact
                  ? 'items-center justify-between gap-2 py-0'
                  : 'flex-col justify-center py-1.5',
              ]"
              :style="{
                top: `${draftPreview.top}px`,
                height: `${draftPreview.height}px`,
              }"
            >
              <span class="truncate text-xs font-semibold">
                {{ draftInvalid ? 'Unavailable' : draftPreview.label }}
              </span>
              <span class="font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0">
                {{ draftPreview.range }}
                <template v-if="!draftPreview.isCompact"> · {{ draftPreview.duration }}</template>
              </span>
            </div>

            <button
              v-for="item in bookingBlocks"
              :key="item.booking.id"
              type="button"
              :data-booking-id="item.booking.id"
              :aria-label="`Edit booking ${item.booking.title || 'Untitled booking'}, ${item.booking.start} to ${item.booking.end}`"
              class="group absolute left-2 right-2 z-10 flex cursor-pointer overflow-hidden rounded-lg border px-3 text-left transition-all duration-150 focus-visible:z-30 focus-visible:outline-2 focus-visible:outline-offset-2 sm:left-3 sm:right-3"
              :class="[
                item.isSelected
                  ? 'z-20 border-accent bg-accent-soft text-ink ring-1 ring-accent/30'
                  : item.isPastBooking
                    ? 'border-line bg-subtle text-ink-secondary hover:border-line-strong'
                    : 'border-line-strong/80 bg-surface text-ink shadow-xs hover:border-accent/60 hover:bg-accent-soft/35',
                item.isCompact
                  ? 'items-center justify-between gap-2 py-0'
                  : 'flex-col justify-center py-1.5',
              ]"
              :style="{
                top: `${item.top}px`,
                height: `${item.height}px`,
              }"
              @click.stop="emit('select-booking', item.booking)"
            >
              <div class="flex min-w-0 items-center justify-between gap-2">
                <span class="truncate text-sm font-medium text-ink">
                  {{ item.booking.title || 'Untitled booking' }}
                </span>
                <span
                  v-if="item.isSelected && !item.isCompact"
                  class="text-[11px] font-medium text-accent whitespace-nowrap shrink-0"
                >
                  Editing
                </span>
              </div>

              <div
                class="flex items-center gap-1.5 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap shrink-0"
              >
                <span>{{ item.booking.start }}–{{ item.booking.end }}</span>
                <template v-if="!item.isCompact">
                  <span aria-hidden="true">·</span>
                  <span class="font-sans">{{ formatDuration(item.durationMin) }}</span>
                </template>
              </div>
            </button>

            <div
              v-if="currentTimeOffset !== null"
              aria-hidden="true"
              class="pointer-events-none absolute inset-x-0 z-30 flex items-center"
              :style="{ top: `${currentTimeOffset}px` }"
            >
              <span
                class="absolute -left-16 w-14 rounded bg-accent px-1.5 py-0.5 text-center font-mono text-[10px] font-medium leading-none text-white tabular-nums sm:-left-[74px] sm:w-[54px]"
              >
                {{ currentTimeLabel }}
              </span>
              <div class="h-[1.5px] w-full bg-accent" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
