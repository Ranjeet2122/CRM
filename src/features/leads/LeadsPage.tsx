import { Phone, Plus, Search, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Link } from '../../components/Link';
import { formatPhone } from '../../../shared/phone';
import { STAGE_LABEL, STAGES, type Stage } from '../../../shared/types';
import { useAppDispatch, useAppSelector, useDebounced, useMe } from '../../app/hooks';
import { ago, formatWhen } from '../../components/format';
import { Avatar, Empty, ErrorNote, PageHead, RowsSkeleton, StagePill } from '../../components/ui';
import { ImportDialog } from './ImportDialog';
import { LeadForm } from './LeadForm';
import { fetchLeads, leadSelectors } from './leadsSlice';
import { matchesLead } from './search';

const PAGE = 50;

export function LeadsPage() {
  const me = useMe();
  const dispatch = useAppDispatch();
  const go = useNavigate();
  const all = useAppSelector(leadSelectors.selectAll);
  const { loaded, complete, error } = useAppSelector((s) => s.leads);
  const team = useAppSelector((s) => s.team.items);
  const [text, setText] = useState('');
  // The stage is part of the address, so the dashboard can link to it.
  const [params, setParams] = useSearchParams();
  const stage = STAGES.find((s) => s === params.get('stage')) ?? '';
  const setStage = (s: Stage | '') => { setParams(s ? { stage: s } : {}, { replace: true }); setShown(PAGE); };
  const [who, setWho] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [dialog, setDialog] = useState<'add' | 'import' | null>(null);
  const q = useDebounced(text);
  const isManager = me.role !== 'EXECUTIVE';
  const rows = useMemo(() => all.filter((l) => (!stage || l.stage === stage) && (!who || l.ownerId === who) && matchesLead(l, q)), [all, q, stage, who]);
  return (
    <>
      <PageHead title="Leads" sub={loaded ? `${rows.length} of ${all.length}${complete ? '' : ', loading more'}` : 'Loading'}>
        {isManager && <button className="btn" onClick={() => setDialog('import')}><Upload className="size-4" />Import CSV</button>}
        <button className="btn btn-primary" onClick={() => setDialog('add')}><Plus className="size-4" />Add lead</button>
      </PageHead>
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-56 flex-1 sm:max-w-xs"><Search className="absolute top-3 left-3 size-4 text-muted" /><input aria-label="Search leads" type="search" placeholder="Name, phone or area" className="input pl-9" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <select aria-label="Stage" className="input w-auto" value={stage} onChange={(e) => setStage(e.target.value as Stage | '')}><option value="">All stages</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
        {isManager && <select aria-label="Assigned to" className="input w-auto" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
      </div>
      {error && <ErrorNote text={error} retry={() => dispatch(fetchLeads())} />}
      {!loaded ? !error && <div className="card"><RowsSkeleton label="Loading leads" tall /></div> : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b border-line">{['Name', 'Phone', 'Stage', 'Looking for', ...(isManager ? ['Assigned to'] : []), 'Last call', 'Next follow-up', ''].map((t) => <th key={t} className="th">{t}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.slice(0, shown).map((l) => (
                <tr key={l.id} className="hover:bg-paper/60">
                  <td className="td whitespace-nowrap"><Link to={`/leads/${l.id}`} className="flex items-center gap-3 font-semibold hover:text-brand"><Avatar name={l.name} /><span>{l.name}{l.city && <span className="block text-xs font-normal text-muted">{l.city}</span>}</span></Link></td>
                  <td className="td whitespace-nowrap tabular-nums">{formatPhone(l.phone)}</td>
                  <td className="td"><StagePill stage={l.stage} /></td>
                  <td className="td max-w-52 truncate">{l.requirement ?? '–'}</td>
                  {isManager && <td className="td whitespace-nowrap">{team.find((e) => e.id === l.ownerId)?.name ?? '–'}</td>}
                  <td className="td whitespace-nowrap text-muted">{ago(l.lastContactedAt)}</td>
                  <td className={`td whitespace-nowrap ${l.nextFollowUpAt && Date.parse(l.nextFollowUpAt) < Date.now() ? 'font-semibold text-bad' : 'text-muted'}`}>{l.nextFollowUpAt ? formatWhen(l.nextFollowUpAt) : '–'}</td>
                  <td className="td"><a className="grid size-10 place-items-center rounded-lg text-brand hover:bg-brand-soft" href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${l.name}`}><Phone className="size-4" /></a></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (all.length ? <Empty title="No leads match">Try a different search or clear the filters.</Empty> : <Empty title="No leads yet">Add your first lead{isManager && ', or import a CSV file'}.</Empty>)}
          {rows.length > shown && <div className="border-t border-line p-3 text-center"><button className="btn" onClick={() => setShown(shown + PAGE)}>Show more</button></div>}
        </div>
      )}
      {dialog === 'add' && <LeadForm onClose={(saved) => { setDialog(null); if (saved) go(`/leads/${saved.id}`, { viewTransition: true }); }} />}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
    </>
  );
}
