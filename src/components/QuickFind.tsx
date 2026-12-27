import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { formatPhone } from '../../shared/phone';
import { useAppSelector, useDebounced } from '../app/hooks';
import { leadSelectors } from '../features/leads/leadsSlice';
import { matchesLead } from '../features/leads/search';
import { Avatar, Dialog, StagePill } from './ui';

/** Jump to any lead from any page. */
export function QuickFind({ onClose }: { onClose: () => void }) {
  const go = useNavigate();
  const leads = useAppSelector(leadSelectors.selectAll);
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const q = useDebounced(text, 150);
  const found = useMemo(() => leads.filter((l) => matchesLead(l, q)).slice(0, 7), [leads, q]);
  const open = (id?: string) => { if (id) { onClose(); go(`/leads/${id}`, { viewTransition: true }); } };
  return (
    <Dialog title="Find a lead" onClose={onClose}>
      <label className="relative block"><Search className="absolute top-3.5 left-3.5 size-5 text-muted" />
        <input autoFocus aria-label="Find a lead" type="search" placeholder="Name, phone or area" className="input min-h-12 pl-11 text-base" value={text}
          onChange={(e) => { setText(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, found.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
            if (e.key === 'Enter') { e.preventDefault(); open(found[at]?.id); }
          }} />
      </label>
      <ul className="mt-3 h-105 overflow-y-auto">
        {found.map((l, i) => (
          <li key={l.id}><button className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${i === at ? 'bg-brand-soft' : ''}`} onPointerEnter={() => setAt(i)} onClick={() => open(l.id)}>
            <Avatar name={l.name} /><span className="min-w-0 flex-1"><b className="block truncate text-sm">{l.name}</b><span className="text-xs text-muted tabular-nums">{formatPhone(l.phone)}{l.city && `, ${l.city}`}</span></span><StagePill stage={l.stage} />
          </button></li>
        ))}
        {!found.length && <li className="py-10 text-center text-sm text-muted">No lead matches “{q}”.</li>}
      </ul>
    </Dialog>
  );
}
