import { ArrowLeft, MessageCircle, Pencil, Phone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Link } from '../../components/Link';
import { COUNTRY_CODE } from '../../../shared/config';
import { formatPhone } from '../../../shared/phone';
import { callStats } from '../../../shared/stats';
import { formatDuration } from '../../../shared/time';
import { STAGE_LABEL, STAGES, type Activity, type Call, type Stage } from '../../../shared/types';
import { call as api } from '../../api/client';
import { useAction, useAppDispatch, useAppSelector, useMe, useRefresh } from '../../app/hooks';
import { formatMoney, formatWhen } from '../../components/format';
import { Room, STAGE_LEVEL } from '../../components/Rooms';
import { CallPill, Dialog, dispositionLabel, Empty, ErrorNote, RowsSkeleton, Skeleton } from '../../components/ui';
import { AudioButton } from '../calls/AudioButton';
import { OutcomeDialog } from '../calls/OutcomeDialog';
import { LeadForm } from './LeadForm';
import { deleteLead, leadSelectors, logOutcome } from './leadsSlice';

export function LeadPage() {
  const { id = '' } = useParams();
  return <LeadDetail key={id} id={id} />;
}

function LeadDetail({ id }: { id: string }) {
  const me = useMe();
  const go = useNavigate();
  const dispatch = useAppDispatch();
  const { busy, run } = useAction();
  const lead = useAppSelector((s) => leadSelectors.selectById(s, id));
  const loaded = useAppSelector((s) => s.leads.loaded);
  const team = useAppSelector((s) => s.team.items);
  const [detail, setDetail] = useState<{ calls: Call[]; activities: Activity[] }>();
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'outcome' | Call | null>(null);
  const load = () => { api('getLead', { id }).then((d) => { setDetail(d); setError(''); }, (e: Error) => setError(e.message)); };
  useRefresh(load, [id]);

  const back = <Link to="/leads" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" />Leads</Link>;
  if (!lead) return loaded ? <>{back}<div className="card"><Empty title="Lead not found">It may have been deleted or assigned to someone else.</Empty></div></> : <Skeleton className="h-75 w-full rounded-3xl" />;
  const move = (stage: Stage) => run(() => dispatch(logOutcome({ leadId: lead.id, stage })).unwrap(), `Moved to ${STAGE_LABEL[stage]}`).then(load);
  const s = callStats(detail?.calls ?? []);
  const digits = lead.phone.replace(/\D/g, '');
  const wa = digits.length > 10 && !digits.startsWith('0') ? digits : COUNTRY_CODE + digits.slice(-10);
  const facts: [string, string][] = [
    ['Looking for', lead.requirement ?? '–'], ['Expected value', formatMoney(lead.value)], ['Area', lead.city ?? '–'], ['Source', lead.source ?? '–'],
    ['Email', lead.email ?? '–'], ['Assigned to', team.find((e) => e.id === lead.ownerId)?.name ?? '–'],
    ['Next follow-up', lead.nextFollowUpAt ? formatWhen(lead.nextFollowUpAt) : 'Not set'], ['Added', formatWhen(lead.createdAt)],
  ];
  return (
    <>
      {back}
      <header className="night grid items-center overflow-hidden rounded-3xl shadow-lift md:grid-cols-[1fr_18rem] lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 p-5 sm:p-8">
          <h1 className="text-4xl leading-none font-extrabold break-words sm:text-5xl">{lead.name}</h1>
          <p className="mt-2 text-lg text-white/80 tabular-nums">{formatPhone(lead.phone)}{lead.value ? <b className="ml-4 text-sun">{formatMoney(lead.value)}</b> : null}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-ink">
            <a className="btn btn-sun" href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}><Phone className="size-4" />Call</a>
            <a className="btn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a>
            <button className="btn" onClick={() => setDialog('outcome')}>Add update</button>
            <button className="btn" onClick={() => setDialog('edit')}><Pencil className="size-4" />Edit</button>
            {me.role === 'ADMIN' && <button className="btn px-3 text-bad" aria-label="Delete lead" onClick={() => setDialog('delete')}><Trash2 className="size-4" /></button>}
          </div>
          <div role="group" aria-label="Stage" className="mt-6 flex flex-wrap gap-1.5">
            {STAGES.map((stage, i) => {
              const now = lead.stage === stage;
              const passed = lead.stage !== 'LOST' && i < STAGES.indexOf(lead.stage);
              return (
                <button key={stage} aria-pressed={now} disabled={busy || now} onClick={() => move(stage)}
                  className={`min-h-9 rounded-xl px-3 text-sm font-semibold transition-colors ${now ? 'bg-sun text-night' : passed ? 'bg-white/28 hover:bg-white/36' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}>{STAGE_LABEL[stage]}</button>
              );
            })}
          </div>
        </div>
        <Room level={STAGE_LEVEL[lead.stage]} assemble className="mx-auto h-48 w-full max-w-88 max-md:mb-4 md:h-72 lg:h-80" />
      </header>
      {error && <ErrorNote text={error} retry={load} />}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-5">
          <dl className="card grid grid-cols-2 gap-x-4 gap-y-4 p-5 text-sm">
            {facts.map(([k, v]) => <div key={k} className={k === 'Looking for' || k === 'Email' ? 'col-span-2' : ''}><dt className="text-muted">{k}</dt><dd className="mt-0.5 font-medium break-words">{v}</dd></div>)}
          </dl>
          <section className="card p-5">
            <h2 className="mb-3 text-lg font-bold">History</h2>
            <ol className="space-y-3 text-sm">
              {!detail && !error && [1, 2, 3].map((i) => <li key={i} className="border-l-2 border-line pl-3"><Skeleton className="h-4 w-36" /><Skeleton className="mt-1.5 h-3 w-24" /></li>)}
              {detail?.activities.map((a) => <li key={a.id} className="border-l-2 border-line pl-3"><p className="break-words whitespace-pre-wrap">{a.text}</p><p className="text-xs text-muted">{a.actorName}, {formatWhen(a.at)}</p></li>)}
            </ol>
          </section>
        </div>
        <section className="card min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3"><h2 className="text-lg font-bold">Calls</h2><p className="text-sm text-muted">{s.calls} calls, {s.connected} connected, {formatDuration(s.talkSec)} talk time</p></div>
          {!detail ? !error && <RowsSkeleton rows={4} label="Loading calls" tall /> : detail.calls.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {detail.calls.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                  <div className="min-w-44 flex-1 text-sm">
                    <p className="font-semibold">{formatWhen(c.startedAt)} <span className="font-normal text-muted">{c.direction === 'INCOMING' ? 'received' : 'made'}</span></p>
                    <p className="text-muted">{[c.durationSec ? formatDuration(c.durationSec) : null, dispositionLabel(c.disposition), c.note].filter(Boolean).join(', ') || 'No outcome yet'}</p>
                  </div>
                  <CallPill status={c.status} /><AudioButton call={c} /><AudioButton call={c} kind="voiceNote" />
                  <button className="btn min-h-9" onClick={() => setDialog(c)}>{c.disposition ? 'Edit outcome' : 'Add outcome'}</button>
                </li>
              ))}
            </ul>
          ) : <Empty title="No calls yet">Calls to this number from {team.find((e) => e.id === lead.ownerId)?.name ?? 'the assigned person'}'s phone will show here.</Empty>}
        </section>
      </div>
      {dialog === 'edit' && <LeadForm lead={lead} onClose={() => { setDialog(null); load(); }} />}
      {dialog === 'outcome' && <OutcomeDialog lead={lead} onClose={() => { setDialog(null); load(); }} />}
      {dialog && typeof dialog === 'object' && <OutcomeDialog lead={lead} call={dialog} onClose={() => { setDialog(null); load(); }} />}
      {dialog === 'delete' && (
        <Dialog title={`Delete ${lead.name}?`} onClose={() => setDialog(null)}>
          <p className="text-sm">The lead is removed for everyone and can't be restored from the CRM. Past calls still count in reports.</p>
          <button className="btn mt-5 btn-bad w-full" disabled={busy}
            onClick={async () => { if (await run(() => dispatch(deleteLead(lead.id)).unwrap(), 'Lead deleted')) go('/leads', { replace: true, viewTransition: true }); }}>Delete lead</button>
        </Dialog>
      )}
    </>
  );
}
