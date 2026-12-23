import { onBeforeUnmount, onMounted, ref } from 'vue';

export function useClock() {
  const now = ref(new Date());
  let timerId: ReturnType<typeof setInterval> | null = null;

  onMounted(() => {
    timerId = setInterval(() => {
      now.value = new Date();
    }, 30_000);
  });

  onBeforeUnmount(() => {
    if (timerId !== null) {
      clearInterval(timerId);
    }
  });

  return { now };
}
