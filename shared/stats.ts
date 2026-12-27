import type { Call, Employee } from './types';
import { daysBetween, hourOf } from './time';

export interface CallStats {
  calls: number;
  outgoing: number;
  connected: number;
  connectRate: number;
  talkSec: number;
  avgTalkSec: number;
  leadsReached: number;
  recorded: number;
}

export function callStats(calls: Call[]): CallStats {
  const connected = calls.filter((c) => c.status === 'CONNECTED');
  const talkSec = connected.reduce((s, c) => s + c.durationSec, 0);
  return {
    calls: calls.length,
    outgoing: calls.filter((c) => c.direction === 'OUTGOING').length,
    connected: connected.length,
    connectRate: calls.length ? connected.length / calls.length : 0,
    talkSec,
    avgTalkSec: connected.length ? talkSec / connected.length : 0,
    leadsReached: new Set(connected.map((c) => c.leadId)).size,
    recorded: calls.filter((c) => c.recordingKey).length,
  };
}

export function statsByEmployee(calls: Call[], employees: Employee[]) {
  const groups = new Map<string, Call[]>();
  for (const c of calls) {
    const mine = groups.get(c.ownerId);
    if (mine) mine.push(c); else groups.set(c.ownerId, [c]);
  }
  return employees
    .filter((e) => e.role === 'EXECUTIVE' || groups.has(e.id))
    .map((employee) => ({ employee, ...callStats(groups.get(employee.id) ?? []) }))
    .sort((a, b) => b.leadsReached - a.leadsReached || b.talkSec - a.talkSec);
}

export interface Bucket { label: string; connected: number; other: number }

/** One day is shown by hour, longer ranges by day. */
export function callBuckets(calls: Call[], from: string, to: string): Bucket[] {
  const split = (cs: Call[]) => {
    const connected = cs.filter((c) => c.status === 'CONNECTED').length;
    return { connected, other: cs.length - connected };
  };
  if (from === to) {
    const hours = calls.map((c) => hourOf(c.startedAt));
    const lo = Math.min(9, ...hours);
    const hi = Math.max(19, ...hours);
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((h) => ({
      label: `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`,
      ...split(calls.filter((_, i) => hours[i] === h)),
    }));
  }
  return daysBetween(from, to).map((d) => ({
    label: `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`,
    ...split(calls.filter((c) => c.day === d)),
  }));
}
