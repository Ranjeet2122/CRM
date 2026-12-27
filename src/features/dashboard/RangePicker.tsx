import { addDays, dayOf } from '../../../shared/time';
import type { Range } from '../calls/callsSlice';

export type Preset = 'today' | 'yesterday' | 'week' | 'month';
const LABEL: Record<Preset, string> = { today: 'Today', yesterday: 'Yesterday', week: '7 days', month: '30 days' };

export function presetRange(p: Preset): Range {
  const today = dayOf(Date.now());
  if (p === 'yesterday') return { from: addDays(today, -1), to: addDays(today, -1) };
  return { from: addDays(today, p === 'week' ? -6 : p === 'month' ? -29 : 0), to: today };
}

export function RangePicker({ value, onChange }: { value: Preset; onChange: (p: Preset) => void }) {
  return (
    <div role="group" aria-label="Date range" className="flex rounded-xl bg-white p-1 shadow-card">
      {(Object.keys(LABEL) as Preset[]).map((p) => (
        <button key={p} aria-pressed={p === value} onClick={() => onChange(p)}
          className={`min-h-9 rounded-lg px-3 transition-colors text-sm font-semibold ${p === value ? 'bg-night text-white' : 'text-muted hover:text-ink'}`}>{LABEL[p]}</button>
      ))}
    </div>
  );
}
