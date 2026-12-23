<script setup lang="ts">
import AppHeader from '@/components/AppHeader.vue';
import ScheduleToolbar from '@/components/ScheduleToolbar.vue';
import DayTimeline from '@/components/DayTimeline.vue';
import BookingForm from '@/components/BookingForm.vue';

</script>

<template>
  <div id="schedule" class="min-h-screen bg-canvas text-ink">
    <AppHeader
      :can-create="false"
      @new-booking=""
    />

    <main class="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-6 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[28px]">
            Boardroom A
          </h1>
          <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-secondary">
            <span>Floor 4 · 8 seats · Display & conferencing</span>
            <span aria-hidden="true">·</span>
            <span class="font-mono text-[13px] tabular-nums">09:00-18:00</span>
          </p>
        </div>
      </div>

      <ScheduleToolbar />

      <div class="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Room schedule">
          <DayTimeline 
          />
           <div ref="formContainerRef">
          <BookingForm />
        </div>
        </section>

      </div>

    </main>


    <footer class="">

    </footer>

  </div>
</template>
