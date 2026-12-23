const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTimeString(value: string): boolean {
  return TIME_RE.test(value);
}

/* parses HH:mm into integer minutes since midnight, or nan if invalid */
export function parseTimeToMinutes(time: string): number {
  if (!isValidTimeString(time)) return Number.NaN;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/* formats integer minutes since midnight into HH:mm */
export function formatMinutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/* returns local calendar date as YYYY-MM-DD */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDate(dt);
}

export function getMinutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function formatReadableDate(dateStr: string, todayStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const dt = parseLocalDate(dateStr);
  const base = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: dt.getFullYear() !== parseLocalDate(todayStr).getFullYear() ? 'numeric' : undefined,
  }).format(dt);
  if (dateStr === todayStr) return `Today, ${base}`;
  if (dateStr === shiftDate(todayStr, 1)) return `Tomorrow, ${base}`;
  if (dateStr === shiftDate(todayStr, -1)) return `Yesterday, ${base}`;
  return base;
}

export function formatFullDate(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(parseLocalDate(dateStr));
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 min';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return hrs === 1 ? '1 hr' : `${hrs} hrs`;
  return `${hrs} hr ${mins} min`;
}
