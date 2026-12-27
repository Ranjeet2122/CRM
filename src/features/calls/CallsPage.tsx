import { Download, PhoneIncoming, PhoneOutgoing } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from '../../components/Link';
import { toCsv } from '../../../shared/csv';
import { phoneKey } from '../../../shared/phone';
import { dayOf, formatDuration } from '../../../shared/time';
import { CALL_STATUS_LABEL, CALL_STATUSES, type Call } from '../../../shared/types';
import { useAppDispatch, useAppSelector, useMe, useRefresh } from '../../app/hooks';
import { formatTime, formatWhen } from '../../components/format';
import { Avatar, CallPill, dispositionLabel, Empty, ErrorNote, PageHead, RowsSkeleton } from '../../components/ui';
import { presetRange, RangePicker, type Preset } from '../dashboard/RangePicker';
import { leadSelectors } from '../leads/leadsSlice';
import { AudioButton } from './AudioButton';
import { fetchCalls } from './callsSlice';
import { OutcomeDialog } from './OutcomeDialog';

const PAGE = 50;

export function CallsPage() {
  const me = useMe();
  const dispatch = useAppDispatch();
  const [preset, setPreset] = useState<Preset>('today');
  const [who, setWho] = useState('');
  const [status, setStatus] = useState('');
  const [recorded, setRecorded] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<Call | null>(null);
  const { from, to } = presetRange(preset);
  const { items, range, error } = useAppSelector((s) => s.calls);
  const team = useAppSelector((s) => s.team.items);
  const leads = useAppSelector(leadSelectors.selectEntities);
  const load = () => { dispatch(fetchCalls({ from, to })); };
  useRefresh(load, [from, to]);
  const rows = useMemo(() => items
    .filter((c) => (!who || c.ownerId === who) && (!status || c.status === status) && (!recorded || c.recordingKey))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt)), [items, who, status, recorded]);
  const name = (id: string) => team.find((e) => e.id === id)?.name ?? '';
  const isManager = me.role !== 'EXECUTIVE';
  const ready = range === `${from}/${to}`;
  const lead = editing && leads[editing.leadId];

  const download = () => {
    const csv = toCsv([
      ['Date', 'Time', 'Lead', 'Phone', 'Executive', 'Direction', 'Result', 'Seconds', 'Outcome', 'Note', 'Recorded'],
      ...rows.map((c) => [c.day, formatTime(c.startedAt), c.leadName, phoneKey(c.phone), name(c.ownerId), c.direction === 'INCOMING' ? 'Received' : 'Made',
        CALL_STATUS_LABEL[c.status], c.durationSec, dispositionLabel(c.disposition) ?? '', c.note ?? '', c.recordingKey ? 'Yes' : 'No']),
    ]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv' }));
    a.download = `calls-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHead title="Calls" sub={ready ? `${rows.length} calls` : 'Loading'}>
        <RangePicker value={preset} onChange={(p) => { setPreset(p); setShown(PAGE); }} />
        {isManager && <button className="btn" onClick={download} disabled={!ready || !rows.length}><Download className="size-4" />Download CSV</button>}
      </PageHead>
      <div className="flex flex-wrap items-center gap-2">
        {isManager && <select aria-label="Team member" className="input w-auto" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
        <select aria-label="Result" className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All results</option>{CALL_STATUSES.map((s) => <option key={s} value={s}>{CALL_STATUS_LABEL[s]}</option>)}</select>
        <label className="flex min-h-10 items-center gap-2 px-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-brand" checked={recorded} onChange={(e) => setRecorded(e.target.checked)} />Only recorded</label>
      </div>
      {error && <ErrorNote text={error} retry={load} />}
      {!ready ? !error && <div className="card"><RowsSkeleton label="Loading calls" /></div> : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b border-line">{['Lead', ...(isManager ? ['Executive'] : []), 'When', 'Result', 'Talk time', 'Outcome', 'Audio'].map((t) => <th key={t} className="th">{t}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.slice(0, shown).map((c) => {
                const Icon = c.direction === 'INCOMING' ? PhoneIncoming : PhoneOutgoing;
                return (
                  <tr key={c.id}>
                    <td className="td"><Link className="flex items-center gap-2.5 font-semibold whitespace-nowrap hover:text-brand" to={`/leads/${c.leadId}`}><span className="relative"><Avatar name={c.leadName} /><span className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-white shadow-card"><Icon className="size-3 text-brand" aria-label={c.direction === 'INCOMING' ? 'Received' : 'Made'} /></span></span><span className="ml-1">{c.leadName}</span></Link></td>
                    {isManager && <td className="td whitespace-nowrap">{name(c.ownerId)}</td>}
                    <td className="td whitespace-nowrap text-muted">{from === to && c.day === dayOf(from) ? formatTime(c.startedAt) : formatWhen(c.startedAt)}</td>
                    <td className="td"><CallPill status={c.status} /></td>
                    <td className="td whitespace-nowrap tabular-nums">{c.durationSec ? formatDuration(c.durationSec) : '–'}</td>
                    <td className="td min-w-40"><button className="text-left hover:text-brand disabled:text-ink" disabled={!leads[c.leadId]} onClick={() => setEditing(c)}>
                      {c.disposition ? <span className="font-medium">{dispositionLabel(c.disposition)}</span> : <span className="font-semibold text-brand">Add outcome</span>}
                      {c.note && <span className="block max-w-56 truncate text-xs text-muted">{c.note}</span>}
                    </button></td>
                    <td className="td"><div className="flex items-center gap-2"><AudioButton call={c} /><AudioButton call={c} kind="voiceNote" />{!c.recordingKey && !c.voiceNoteKey && <span className="text-muted">–</span>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <Empty title="No calls match">Try a longer period or clear the filters.</Empty>}
          {rows.length > shown && <div className="border-t border-line p-3 text-center"><button className="btn" onClick={() => setShown(shown + PAGE)}>Show more</button></div>}
        </div>
      )}
      {editing && lead && <OutcomeDialog lead={lead} call={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
