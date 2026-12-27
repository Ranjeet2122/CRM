import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { callBuckets, callStats, statsByEmployee } from '../../../shared/stats';
import { formatDuration } from '../../../shared/time';
import { useAppDispatch, useAppSelector, useMe, useRefresh } from '../../app/hooks';
import { CallPill, Empty, ErrorNote, PageHead, Pill, Spinner } from '../../components/ui';
import { formatWhen } from '../../components/format';
import { fetchCalls } from '../calls/callsSlice';
import { CallsChart } from './CallsChart';
import { presetRange, RangePicker, type Preset } from './RangePicker';

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function DashboardPage() {
  const me = useMe();
  const dispatch = useAppDispatch();
  const [preset, setPreset] = useState<Preset>('today');
  const { from, to } = presetRange(preset);
  const { items: calls, range, error } = useAppSelector((s) => s.calls);
  const team = useAppSelector((s) => s.team.items);
  const load = () => { dispatch(fetchCalls({ from, to })); };
  useRefresh(load, [from, to]);
  const s = useMemo(() => callStats(calls), [calls]);
  const rows = useMemo(() => statsByEmployee(calls, team), [calls, team]);
  const buckets = useMemo(() => callBuckets(calls, from, to), [calls, from, to]);
  const isManager = me.role !== 'EXECUTIVE';
  const needOutcome = calls.filter((c) => c.status === 'CONNECTED' && !c.disposition);
  const ready = range === `${from}/${to}`;

  const tiles = [
    { label: 'Leads reached', value: s.leadsReached, sub: 'Spoke at least once' },
    { label: 'Calls', value: s.calls, sub: `${s.outgoing} made, ${s.calls - s.outgoing} received` },
    { label: 'Connected', value: pct(s.connectRate), sub: `${s.connected} of ${s.calls} calls` },
    { label: 'Talk time', value: formatDuration(s.talkSec), sub: `${formatDuration(s.avgTalkSec)} average` },
  ];
  return (
    <>
      <PageHead title={isManager ? 'Team performance' : `Hello, ${me.name.split(' ')[0]}`} sub={isManager ? `${team.filter((e) => e.onDuty).length} on duty now` : 'Your calls and results'}>
        <RangePicker value={preset} onChange={setPreset} />
      </PageHead>
      {error && <ErrorNote text={error} retry={load} />}
      {!ready ? !error && <Spinner label="Loading calls" /> : (
        <>
          <dl className="card grid grid-cols-2 lg:grid-cols-4">
            {tiles.map((t, i) => (
              <div key={t.label} className={`p-4 sm:p-5 ${i % 2 ? 'border-l border-line' : ''} ${i > 1 ? 'border-t border-line lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
                <dt className="text-sm text-muted">{t.label}</dt>
                <dd className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t.value}</dd>
                <dd className="mt-1 text-xs text-muted sm:text-sm">{t.sub}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
            <section className="card min-w-0 p-5">
              <h2 className="mb-3 font-bold">{from === to ? 'Calls by hour' : 'Calls by day'}</h2>
              {calls.length ? <CallsChart data={buckets} /> : <Empty title="No calls in this period">Calls appear here after a phone syncs.</Empty>}
            </section>
            <section className="card min-w-0">
              <div className="flex items-baseline justify-between px-5 pt-5 pb-2"><h2 className="font-bold">Waiting for an outcome</h2><span className="text-sm text-muted">{needOutcome.length} calls</span></div>
              {needOutcome.length ? (
                <ul className="divide-y divide-line">
                  {needOutcome.slice(0, 6).map((c) => (
                    <li key={c.id}><Link to={`/leads/${c.leadId}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-paper">
                      <span className="min-w-0 flex-1"><b className="block truncate text-sm">{c.leadName}</b><span className="text-xs text-muted">{formatWhen(c.startedAt)}{isManager && `, ${team.find((e) => e.id === c.ownerId)?.name ?? ''}`}</span></span>
                      <span className="text-sm text-muted tabular-nums">{formatDuration(c.durationSec)}</span><CallPill status={c.status} />
                    </Link></li>
                  ))}
                </ul>
              ) : <Empty title="All caught up">Every connected call has an outcome.</Empty>}
            </section>
          </div>
          {isManager && (
            <section className="card">
              <h2 className="px-4 pt-5 pb-2 font-bold">By person</h2>
              <div className="overflow-x-auto">
                <table className="w-full tabular-nums">
                  <thead><tr className="border-b border-line">{['Name', 'Leads reached', 'Calls', 'Connected', 'Talk time', 'Average call', 'Recorded'].map((t) => <th key={t} className="th">{t}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => (
                      <tr key={r.employee.id}>
                        <td className="td font-semibold whitespace-nowrap">{r.employee.name} {r.employee.onDuty && <span className="ml-1"><Pill tone="good">On duty</Pill></span>}</td>
                        <td className="td">{r.leadsReached}</td><td className="td">{r.calls}</td>
                        <td className="td">{r.calls ? pct(r.connectRate) : '–'}</td>
                        <td className="td whitespace-nowrap">{formatDuration(r.talkSec)}</td><td className="td whitespace-nowrap">{formatDuration(r.avgTalkSec)}</td>
                        <td className="td">{r.connected ? `${r.recorded} of ${r.connected}` : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows.length && <Empty title="No sales executives yet"><Link className="font-semibold text-brand" to="/team">Add your team</Link></Empty>}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
