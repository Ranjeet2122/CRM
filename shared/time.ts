import { UTC_OFFSET_MINUTES } from './config';

const OFFSET = UTC_OFFSET_MINUTES * 60_000;
export const DAY_MS = 86_400_000;

/** Office-local calendar day of an instant, as YYYY-MM-DD. */
export function dayOf(at: string | number | Date): string {
  return new Date(new Date(at).getTime() + OFFSET).toISOString().slice(0, 10);
}
export function hourOf(at: string | number | Date): number {
  return new Date(new Date(at).getTime() + OFFSET).getUTCHours();
}
export function dayStart(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - OFFSET).toISOString();
}
export function dayEnd(day: string): string {
  return new Date(Date.parse(dayStart(day)) + DAY_MS - 1).toISOString();
}
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export function formatDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}
