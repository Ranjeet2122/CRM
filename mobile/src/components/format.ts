import { addDays, dayOf, dayStart } from '../../../shared/time';
import { UTC_OFFSET_MINUTES } from '../../../shared/config';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatWhen(iso: string): string {
  const local = new Date(Date.parse(iso) + UTC_OFFSET_MINUTES * 60_000);
  const h = local.getUTCHours();
  const time = `${h % 12 || 12}:${String(local.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  const day = dayOf(iso);
  const today = dayOf(Date.now());
  const label = day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : day === addDays(today, 1) ? 'Tomorrow'
    : `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}`;
  return `${label}, ${time}`;
}

/** An office-time instant, e.g. tomorrow at 11. */
export const atHour = (daysFromNow: number, hour: number) =>
  new Date(Date.parse(dayStart(addDays(dayOf(Date.now()), daysFromNow))) + hour * 3_600_000).toISOString();
