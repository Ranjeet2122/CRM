import { Clock3, Handshake, PhoneCall, PhoneIncoming } from 'lucide-react';
import { useMemo, useState } from 'react';
import { callBuckets, callStats, statsByEmployee } from '../../../shared/stats';
import { formatDuration } from '../../../shared/time';
import { useAppDispatch, useAppSelector, useMe, useRefresh } from '../../app/hooks';
import { formatWhen } from '../../components/format';
import { Link } from '../../components/Link';
import { Tilt } from '../../components/Tilt';
import { Avatar, Empty, ErrorNote, Pill, RowsSkeleton, Skeleton } from '../../components/ui';
import { fetchCalls } from '../calls/callsSlice';
import { CallsChart } from './CallsChart';
import { presetRange, RangePicker, type Preset } from './RangePicker';
import { SalesHome } from './SalesHome';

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
  const mostTalk = Math.max(1, ...rows.map((r) => r.talkSec));
  const duty = team.filter((e) => e.onDuty).length;

  const tiles = [
    { label: 'Leads reached', value: s.leadsReached, sub: 'Spoke at least once', icon: Handshake, tone: 'bg-sun text-night shadow-[0_4px_0_var(--color-sun-dark)]' },
    { label: 'Calls', value: s.calls, sub: `${s.outgoing} made, ${s.calls - s.outgoing} received`, icon: PhoneCall, tone: 'bg-brand text-white shadow-[0_4px_0_#2b2494]' },
    { label: 'Connected', value: pct(s.connectRate), sub: `${s.connected} of ${s.calls} calls`, icon: PhoneIncoming, tone: 'bg-[#b9b2fb] text-night shadow-[0_4px_0_#8379dd]' },
    { label: 'Talk time', value: formatDuration(s.talkSec), sub: `${formatDuration(s.avgTalkSec)} average`, icon: Clock3, tone: 'bg-night text-white shadow-[0_4px_0_#060419]' },
  ];
  return (
    <>
      <SalesHome title={isManager ? 'Team performance' : `Hello, ${me.name.split(' ')[0]}`} sub={isManager ? (team.length ? `${duty} ${duty === 1 ? 'person' : 'people'} on duty now` : 'Your sales team') : 'Your leads and results'} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Calls</h2><RangePicker value={preset} onChange={setPreset} />
      </div>
      {error && <ErrorNote text={error} retry={load} />}
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map(({ label, value, sub, icon: Icon, tone }) => (
          <Tilt key={label} className="card p-4 sm:p-5">
            <dt className="flex items-center gap-2.5 text-sm font-semibold"><span className={`grid size-9 place-items-center rounded-xl ${tone}`}><Icon className="size-4.5" aria-hidden="true" /></span>{label}</dt>
            <dd className="mt-3 h-10 font-display text-3xl leading-10 font-extrabold whitespace-nowrap sm:text-4xl sm:leading-10">{ready ? value : <Skeleton className="h-9 w-24" />}</dd>
            <dd className="mt-0.5 h-5 truncate text-xs leading-5 text-muted sm:text-sm">{ready ? sub : <Skeleton className="mt-1 h-3.5 w-32" />}</dd>
          </Tilt>
        ))}
      </dl>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <section className="card min-w-0 p-5">
          <h2 className="mb-3 text-lg font-bold">{from === to ? 'Calls by hour' : 'Calls by day'}</h2>
          <div className="min-h-83">
            {!ready ? <Skeleton className="h-75 w-full" /> : calls.length ? <CallsChart data={buckets} /> : <Empty title="No calls in this period">Calls appear here after a phone syncs.</Empty>}
          </div>
        </section>
        <section className="card min-w-0">
          <div className="flex items-baseline justify-between px-5 pt-5 pb-2"><h2 className="text-lg font-bold">Waiting for an outcome</h2><span className="text-sm text-muted">{ready && `${needOutcome.length} calls`}</span></div>
          <div className="min-h-83">
            {!ready ? <RowsSkeleton rows={5} label="Loading calls" /> : needOutcome.length ? (
              <ul className="divide-y divide-line">
                {needOutcome.slice(0, 5).map((c) => (
                  <li key={c.id}><Link to={`/leads/${c.leadId}`} className="flex min-h-15 items-center gap-3 px-5 py-2 hover:bg-paper">
                    <Avatar name={c.leadName} />
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{c.leadName}</b><span className="block truncate text-xs text-muted">{formatWhen(c.startedAt)}{isManager && `, ${team.find((e) => e.id === c.ownerId)?.name ?? ''}`}</span></span>
                    <span className="text-sm text-muted tabular-nums">{formatDuration(c.durationSec)}</span>
                  </Link></li>
                ))}
              </ul>
            ) : <Empty title="All caught up">Every connected call has an outcome.</Empty>}
          </div>
        </section>
      </div>
      {isManager && (
        <section className="card overflow-hidden">
          <h2 className="px-5 pt-5 pb-2 text-lg font-bold">By person</h2>
          {!ready ? <RowsSkeleton rows={4} label="Loading team results" /> : (
            <div className="overflow-x-auto">
              <table className="w-full tabular-nums">
                <thead><tr className="border-b border-line">{['Name', 'Leads reached', 'Calls', 'Connected', 'Talk time', 'Average call', 'Recorded'].map((t) => <th key={t} className="th">{t}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.employee.id}>
                      <td className="td"><span className="flex items-center gap-3 font-semibold whitespace-nowrap"><Avatar name={r.employee.name} />{r.employee.name}{r.employee.onDuty && <Pill tone="good">On duty</Pill>}</span></td>
                      <td className="td font-display text-xl leading-none font-bold">{r.leadsReached}</td><td className="td">{r.calls}</td>
                      <td className="td">{r.calls ? pct(r.connectRate) : '–'}</td>
                      <td className="td min-w-40 whitespace-nowrap">{formatDuration(r.talkSec)}<span className="mt-1 block h-1.5 rounded-full bg-paper"><i className="block h-full rounded-full bg-brand" style={{ width: `${(r.talkSec / mostTalk) * 100}%` }} /></span></td>
                      <td className="td whitespace-nowrap">{formatDuration(r.avgTalkSec)}</td>
                      <td className="td">{r.connected ? `${r.recorded} of ${r.connected}` : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <Empty title="No sales executives yet"><Link className="font-semibold text-brand" to="/team">Add your team</Link></Empty>}
            </div>
          )}
        </section>
      )}
    </>
  );
}
