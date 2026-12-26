export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDaysKey(key: string, delta: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + delta);
  return toDateKey(date);
}

export function weekdayOf(key: string): number {
  return fromDateKey(key).getDay();
}

export function monthShortOf(key: string): string {
  return MONTH_SHORT[fromDateKey(key).getMonth()];
}

export function dayOfMonth(key: string): number {
  return fromDateKey(key).getDate();
}

export function yearOf(key: string): string {
  return String(fromDateKey(key).getFullYear());
}

export function formatLongDate(key: string): string {
  const date = fromDateKey(key);
  return `${WEEKDAY_LONG[date.getDay()]}, ${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatMediumDate(key: string): string {
  const date = fromDateKey(key);
  return `${WEEKDAY_SHORT[date.getDay()]}, ${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
}

export function formatMonthDay(key: string): string {
  const date = fromDateKey(key);
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
}

export function formatMDY(key: string): string {
  const date = fromDateKey(key);
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function relativeDateLabel(key: string, today = todayKey()): string {
  if (key === today) return 'Today';
  if (key === addDaysKey(today, -1)) return 'Yesterday';
  if (key === addDaysKey(today, 1)) return 'Tomorrow';
  return WEEKDAY_LONG[weekdayOf(key)];
}

export function isToday(key: string): boolean {
  return key === todayKey();
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(total)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${pad2(hours)}:${pad2(minutes)}`;
}

export function formatTime(time: string): string {
  const total = timeToMinutes(time);
  const hours24 = Math.floor(total / 60);
  const minutes = total % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return minutes === 0 ? `${hours12} ${suffix}` : `${hours12}:${pad2(minutes)} ${suffix}`;
}

export function formatHour(hour24: number): string {
  const normalized = ((hour24 % 24) + 24) % 24;
  const suffix = normalized >= 12 ? 'PM' : 'AM';
  const hours12 = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${hours12} ${suffix}`;
}

export function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded}m`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

export function formatClockLong(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${pad2(minutes)}:${pad2(seconds)}`;
}

export function startOfWeekMonday(key: string): string {
  const weekday = weekdayOf(key);
  return addDaysKey(key, weekday === 0 ? -6 : 1 - weekday);
}

export function startOfMonth(key: string): string {
  return `${key.slice(0, 8)}01`;
}

export function addMonths(key: string, delta: number): string {
  const date = fromDateKey(key);
  const target = new Date(date.getFullYear(), date.getMonth() + delta, 1, 12, 0, 0, 0);
  return toDateKey(target);
}

export function daysInMonth(key: string): number {
  const date = fromDateKey(key);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function formatNum(value: number, decimals = 1): string {
  const rounded = Math.round(value * 10 ** decimals) / 10 ** decimals;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatSessionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function minuteOfDayNow(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const fromMs = Date.parse(`${fromKey}T00:00:00Z`);
  const toMs = Date.parse(`${toKey}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86400000);
}

// Formats a future date in a clean countdown: days, weeks, or months + weeks + days.
export function formatCountdown(targetDate: string, fromDate = todayKey()): string {
  const days = daysBetweenKeys(fromDate, targetDate);
  if (days < 0) return 'Done';
  if (days === 0) return 'Today';
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} left`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    const rest = days % 7;
    const parts = [`${weeks} ${weeks === 1 ? 'wk' : 'wks'}`];
    if (rest > 0) parts.push(`${rest} ${rest === 1 ? 'day' : 'days'}`);
    return parts.join(', ');
  }
  const [targetYear, targetMonth] = targetDate.split('-').map(Number);
  const [fromYear, fromMonth, fromDay] = fromDate.split('-').map(Number);
  let months = (targetYear - fromYear) * 12 + (targetMonth - fromMonth);
  if (months > 0) {
    const anniversary = new Date(Date.UTC(fromYear, fromMonth - 1 + months, fromDay));
    if (anniversary.getTime() > Date.parse(`${targetDate}T00:00:00Z`)) months -= 1;
  }
  months = Math.max(1, months);
  const anniversary = new Date(Date.UTC(fromYear, fromMonth - 1 + months, fromDay));
  const anchorKey = anniversary.toISOString().slice(0, 10);
  const remaining = Math.max(0, daysBetweenKeys(anchorKey, targetDate));
  const weeks = Math.floor(remaining / 7);
  const rest = remaining % 7;
  const parts = [`${months} ${months === 1 ? 'mo' : 'mos'}`];
  if (weeks > 0) parts.push(`${weeks} ${weeks === 1 ? 'wk' : 'wks'}`);
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? 'day' : 'days'}`);
  return parts.join(', ');
}
