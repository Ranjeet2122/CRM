import { Phone } from 'lucide-react';
import { useState } from 'react';
import { Link } from '../../components/Link';
import { dayEnd, dayOf } from '../../../shared/time';
import type { Lead } from '../../../shared/types';
import { useAppSelector, useMe } from '../../app/hooks';
import { formatWhen } from '../../components/format';
import { Avatar, Empty, PageHead, RowsSkeleton, StagePill } from '../../components/ui';
import { OutcomeDialog } from '../calls/OutcomeDialog';
import { leadSelectors } from '../leads/leadsSlice';

export function FollowUpsPage() {
  const me = useMe();
  const all = useAppSelector(leadSelectors.selectAll);
  const loaded = useAppSelector((s) => s.leads.loaded);
  const team = useAppSelector((s) => s.team.items);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [who, setWho] = useState('');
  const isManager = me.role !== 'EXECUTIVE';
  const now = new Date().toISOString();
  const tonight = dayEnd(dayOf(now));
  const due = all.filter((l) => l.nextFollowUpAt && (!who || l.ownerId === who)).sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!));
  const groups: [string, Lead[]][] = [
    ['Overdue', due.filter((l) => l.nextFollowUpAt! < now)],
    ['Later today', due.filter((l) => l.nextFollowUpAt! >= now && l.nextFollowUpAt! <= tonight)],
    ['Coming up', due.filter((l) => l.nextFollowUpAt! > tonight)],
  ];
  if (!loaded) return <><PageHead title="Follow-ups" sub="Loading" /><div className="card"><RowsSkeleton label="Loading follow-ups" /></div></>;
  return (
    <>
      <PageHead title="Follow-ups" sub={`${groups[0]![1].length} overdue, ${groups[1]![1].length} later today`}>
        {isManager && <select aria-label="Assigned to" className="input w-auto" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
      </PageHead>
      {!due.length && <div className="card"><Empty title="No follow-ups planned">Set a follow-up date on a lead and it shows here.</Empty></div>}
      {groups.map(([title, leads]) => leads.length > 0 && (
        <section key={title}>
          <h2 className={`mb-2 flex items-center gap-2 text-xl font-bold ${title === 'Overdue' ? 'text-bad' : ''}`}>{title}<span className="rounded-lg bg-white px-2 text-base shadow-card">{leads.length}</span></h2>
          <ul className="card divide-y divide-line">
            {leads.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
                <Avatar name={l.name} />
                <div className="min-w-48 flex-1"><Link to={`/leads/${l.id}`} className="font-semibold hover:text-brand">{l.name}</Link><p className="text-muted">{[l.requirement, isManager && team.find((e) => e.id === l.ownerId)?.name].filter(Boolean).join(', ')}</p></div>
                <StagePill stage={l.stage} /><span className="w-36 text-muted">{formatWhen(l.nextFollowUpAt!)}</span>
                <a className="btn" href={`tel:${l.phone.replace(/[^\d+]/g, '')}`}><Phone className="size-4" />Call</a>
                <button className="btn" onClick={() => setEditing(l)}>Update</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {editing && <OutcomeDialog lead={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
