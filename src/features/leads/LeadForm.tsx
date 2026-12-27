import { useState, type FormEvent } from 'react';
import { STAGE_LABEL, STAGES, type Lead, type Stage } from '../../../shared/types';
import { useAction, useAppDispatch, useAppSelector, useMe } from '../../app/hooks';
import { fromInput, toInput } from '../../components/format';
import { Dialog, Field } from '../../components/ui';
import { saveLead } from './leadsSlice';

export function LeadForm({ lead, onClose }: { lead?: Lead; onClose: (saved?: Lead) => void }) {
  const me = useMe();
  const team = useAppSelector((s) => s.team.items).filter((e) => e.active || e.id === lead?.ownerId);
  const dispatch = useAppDispatch();
  const { busy, run } = useAction();
  const [f, setF] = useState({
    name: lead?.name ?? '', phone: lead?.phone ?? '', email: lead?.email ?? '', city: lead?.city ?? '', source: lead?.source ?? '',
    requirement: lead?.requirement ?? '', value: lead?.value?.toString() ?? '', stage: lead?.stage ?? 'NEW' as Stage,
    ownerId: lead?.ownerId ?? me.id, nextFollowUpAt: toInput(lead?.nextFollowUpAt),
  });
  const bind = (k: keyof typeof f) => ({ className: 'input', value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const saved = await run(() => dispatch(saveLead({
      ...f, id: lead?.id, value: f.value ? Number(f.value) : null, nextFollowUpAt: fromInput(f.nextFollowUpAt),
    })).unwrap(), lead ? 'Lead saved' : 'Lead added');
    if (saved) onClose(saved);
  };
  return (
    <Dialog title={lead ? 'Edit lead' : 'Add lead'} onClose={() => onClose()}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <Field label="Name"><input {...bind('name')} required maxLength={120} /></Field>
        <Field label="Phone"><input {...bind('phone')} type="tel" required /></Field>
        <Field label="Email"><input {...bind('email')} type="email" /></Field>
        <Field label="Area or city"><input {...bind('city')} /></Field>
        <Field label="Source"><input {...bind('source')} list="lead-sources" /></Field>
        <datalist id="lead-sources">{['Instagram', 'Facebook ad', 'Website', 'Referral', 'Walk-in'].map((s) => <option key={s} value={s} />)}</datalist>
        <Field label="Expected value (₹)"><input {...bind('value')} type="number" min="0" /></Field>
        <div className="sm:col-span-2"><Field label="Requirement"><textarea {...bind('requirement')} rows={2} maxLength={2000} /></Field></div>
        <Field label="Stage"><select {...bind('stage')}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></Field>
        <Field label="Next follow-up"><input {...bind('nextFollowUpAt')} type="datetime-local" /></Field>
        {me.role !== 'EXECUTIVE' && <div className="sm:col-span-2"><Field label="Assigned to" hint="Calls are tracked from this person's phone."><select {...bind('ownerId')}>{team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field></div>}
        <button className="btn btn-primary sm:col-span-2" disabled={busy}>{lead ? 'Save lead' : 'Add lead'}</button>
      </form>
    </Dialog>
  );
}
