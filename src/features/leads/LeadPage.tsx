import { ArrowLeft, MessageCircle, Pencil, Phone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { COUNTRY_CODE } from '../../../shared/config';
import { formatPhone } from '../../../shared/phone';
import { callStats } from '../../../shared/stats';
import { formatDuration } from '../../../shared/time';
import type { Activity, Call } from '../../../shared/types';
import { call as api } from '../../api/client';
import { useAction, useAppDispatch, useAppSelector, useMe, useRefresh } from '../../app/hooks';
import { formatMoney, formatWhen } from '../../components/format';
import { CallPill, Dialog, dispositionLabel, Empty, ErrorNote, Spinner, StagePill } from '../../components/ui';
import { AudioButton } from '../calls/AudioButton';
import { OutcomeDialog } from '../calls/OutcomeDialog';
import { LeadForm } from './LeadForm';
import { deleteLead, leadSelectors } from './leadsSlice';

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
  if (!lead) return loaded ? <>{back}<div className="card"><Empty title="Lead not found">It may have been deleted or assigned to someone else.</Empty></div></> : <Spinner label="Loading lead" />;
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
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold tracking-tight">{lead.name}<StagePill stage={lead.stage} /></h1>
          <p className="mt-0.5 text-muted tabular-nums">{formatPhone(lead.phone)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-primary" href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}><Phone className="size-4" />Call</a>
          <a className="btn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a>
          <button className="btn" onClick={() => setDialog('outcome')}>Add update</button>
          <button className="btn" onClick={() => setDialog('edit')}><Pencil className="size-4" />Edit</button>
          {me.role === 'ADMIN' && <button className="btn px-3 text-bad" aria-label="Delete lead" onClick={() => setDialog('delete')}><Trash2 className="size-4" /></button>}
        </div>
      </header>
      {error && <ErrorNote text={error} retry={load} />}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-5">
          <dl className="card grid grid-cols-2 gap-x-4 gap-y-4 p-5 text-sm">
            {facts.map(([k, v]) => <div key={k} className={k === 'Looking for' || k === 'Email' ? 'col-span-2' : ''}><dt className="text-muted">{k}</dt><dd className="mt-0.5 font-medium break-words">{v}</dd></div>)}
          </dl>
          <section className="card p-5">
            <h2 className="mb-3 font-bold">History</h2>
            <ol className="space-y-3 text-sm">
              {detail?.activities.map((a) => <li key={a.id} className="border-l-2 border-line pl-3"><p className="break-words whitespace-pre-wrap">{a.text}</p><p className="text-xs text-muted">{a.actorName}, {formatWhen(a.at)}</p></li>)}
            </ol>
          </section>
        </div>
        <section className="card min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3"><h2 className="font-bold">Calls</h2><p className="text-sm text-muted">{s.calls} calls, {s.connected} connected, {formatDuration(s.talkSec)} talk time</p></div>
          {!detail ? !error && <Spinner label="Loading calls" /> : detail.calls.length ? (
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
          <button className="btn mt-5 w-full border-bad bg-bad text-white hover:bg-red-800" disabled={busy}
            onClick={async () => { if (await run(() => dispatch(deleteLead(lead.id)).unwrap(), 'Lead deleted')) go('/leads', { replace: true }); }}>Delete lead</button>
        </Dialog>
      )}
    </>
  );
}
