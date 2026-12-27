import { addDays, dayOf } from '../../shared/time';

const TZ = 'Asia/Kolkata';
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: TZ });

export const formatTime = (iso: string) => time.format(new Date(iso));

export function formatDay(iso: string) {
  const d = dayOf(iso);
  const today = dayOf(Date.now());
  if (d === today) return 'Today';
  if (d === addDays(today, -1)) return 'Yesterday';
  if (d === addDays(today, 1)) return 'Tomorrow';
  return date.format(new Date(iso));
}
export const formatWhen = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

export function ago(iso?: string | null) {
  if (!iso) return 'Never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  return formatDay(iso);
}

export const formatMoney = (v?: number | null) =>
  v == null ? '–' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);

/** For <input type="datetime-local">, in office time whatever the computer's own time zone is. */
export const toInput = (iso?: string | null) => (iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16) : '');
export const fromInput = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);

/** ₹12.5L, ₹1.2Cr: for headlines, where the exact amount doesn't matter. */
export const formatMoneyShort = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 }).format(v);
