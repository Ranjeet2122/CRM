import { useState } from 'react';
import { Link } from 'react-router';
import { STAGE_LABEL, STAGES, type Stage } from '../../../shared/types';
import { useAction, useAppDispatch, useAppSelector, useMe } from '../../app/hooks';
import { ago, formatMoney } from '../../components/format';
import { PageHead, Spinner } from '../../components/ui';
import { leadSelectors, logOutcome } from './leadsSlice';

const MAX = 40;

export function PipelinePage() {
  const me = useMe();
  const dispatch = useAppDispatch();
  const { run } = useAction();
  const leads = useAppSelector(leadSelectors.selectAll);
  const loaded = useAppSelector((s) => s.leads.loaded);
  const team = useAppSelector((s) => s.team.items);
  const [who, setWho] = useState('');
  const [over, setOver] = useState<Stage | null>(null);
  const move = (leadId: string, stage: Stage) => run(() => dispatch(logOutcome({ leadId, stage })).unwrap(), `Moved to ${STAGE_LABEL[stage]}`);
  const visible = leads.filter((l) => !who || l.ownerId === who);
  const open = visible.filter((l) => l.stage !== 'WON' && l.stage !== 'LOST').reduce((s, l) => s + (l.value ?? 0), 0);
  if (!loaded) return <Spinner label="Loading pipeline" />;
  return (
    <>
      <PageHead title="Pipeline" sub={`${formatMoney(open)} in open leads`}>
        {me.role !== 'EXECUTIVE' && <select aria-label="Assigned to" className="input w-auto" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
      </PageHead>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 sm:scroll-px-6 lg:scroll-px-8 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {STAGES.map((stage) => {
          const col = visible.filter((l) => l.stage === stage);
          return (
            <section key={stage} aria-label={STAGE_LABEL[stage]} className={`w-64 shrink-0 snap-start rounded-xl p-2 ${over === stage ? 'bg-brand-soft' : 'bg-ink/5'}`}
              onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); if (leads.some((l) => l.id === id && l.stage !== stage)) move(id, stage); }}>
              <header className="px-2 pt-1 pb-3"><h2 className="flex justify-between text-sm font-bold">{STAGE_LABEL[stage]}<span className="text-muted">{col.length}</span></h2><p className="text-xs text-muted">{formatMoney(col.reduce((s, l) => s + (l.value ?? 0), 0))}</p></header>
              <ul className="space-y-2">
                {col.slice(0, MAX).map((l) => (
                  <li key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)} className="card cursor-grab p-3 text-sm">
                    <Link draggable={false} to={`/leads/${l.id}`} className="font-semibold hover:text-brand">{l.name}</Link>
                    <p className="truncate text-muted">{l.requirement}</p>
                    <p className="mt-2 flex justify-between text-xs text-muted"><b className="text-ink">{formatMoney(l.value)}</b>{l.lastContactedAt ? ago(l.lastContactedAt) : 'Not called'}</p>
                    <select aria-label={`Stage for ${l.name}`} className="mt-2 min-h-8 w-full rounded-md border border-line px-1.5 text-xs" value={l.stage} onChange={(e) => move(l.id, e.target.value as Stage)}>
                      {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
              {col.length > MAX && <p className="p-2 text-center text-xs text-muted">{col.length - MAX} more on the Leads page</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
