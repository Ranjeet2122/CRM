import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Employee, Role } from '../../../shared/types';
import { useAction, useAppDispatch, useAppSelector, useMe } from '../../app/hooks';
import { ago } from '../../components/format';
import { Avatar, Dialog, Field, PageHead, Pill, RowsSkeleton } from '../../components/ui';
import { createEmployee, updateEmployee } from './teamSlice';

const ROLE_LABEL: Record<Role, string> = { ADMIN: 'Admin', MANAGER: 'Manager', EXECUTIVE: 'Sales executive' };

export function TeamPage() {
  const me = useMe();
  const { items, loaded } = useAppSelector((s) => s.team);
  const [dialog, setDialog] = useState<Employee | 'add' | null>(null);
  if (!loaded) return <><PageHead title="Team" sub="Loading" /><div className="card"><RowsSkeleton label="Loading team" tall /></div></>;
  return (
    <>
      <PageHead title="Team" sub={`${items.filter((e) => e.active).length} active`}>
        {me.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => setDialog('add')}><Plus className="size-4" />Add person</button>}
      </PageHead>
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead><tr className="border-b border-line">{['Name', 'Role', 'Status', 'Phone app', 'Last sync', 'Battery', ''].map((t) => <th key={t} className="th">{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {items.map((e) => (
              <tr key={e.id}>
                <td className="td"><span className="flex items-center gap-3"><Avatar name={e.name} /><span><b className="whitespace-nowrap">{e.name}</b><span className="block text-xs text-muted">{e.email}</span></span></span></td>
                <td className="td whitespace-nowrap">{ROLE_LABEL[e.role]}</td>
                <td className="td">{!e.active ? <Pill>Turned off</Pill> : e.onDuty ? <Pill tone="good">On duty</Pill> : <Pill>Off duty</Pill>}</td>
                <td className="td whitespace-nowrap">{e.deviceModel ?? <span className="text-muted">Not connected</span>}</td>
                <td className="td whitespace-nowrap text-muted">{ago(e.lastSyncAt)}</td>
                <td className="td tabular-nums">{e.battery == null ? '–' : `${e.battery}%`}</td>
                <td className="td text-right">{me.role === 'ADMIN' && <button className="btn min-h-9" aria-label={`Edit ${e.name}`} onClick={() => setDialog(e)}>Edit</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dialog && <PersonDialog person={dialog === 'add' ? undefined : dialog} onClose={() => setDialog(null)} />}
    </>
  );
}

function PersonDialog({ person, onClose }: { person?: Employee; onClose: () => void }) {
  const me = useMe();
  const dispatch = useAppDispatch();
  const { busy, run } = useAction();
  const [name, setName] = useState(person?.name ?? '');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [role, setRole] = useState<Role>(person?.role ?? 'EXECUTIVE');
  const self = person?.id === me.id;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = person
      ? await run(() => dispatch(updateEmployee({ id: person.id, name, phone, role })).unwrap(), 'Saved')
      : await run(() => dispatch(createEmployee({ name, email, phone, role })).unwrap(), `Invitation sent to ${email}`);
    if (ok) onClose();
  };
  const toggle = async () => {
    if (person && await run(() => dispatch(updateEmployee({ id: person.id, active: !person.active })).unwrap(), person.active ? 'Access turned off' : 'Access turned on')) onClose();
  };
  return (
    <Dialog title={person ? `Edit ${person.name}` : 'Add person'} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Name"><input className="input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {!person && <Field label="Email" hint="They get a temporary password by email."><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
        <Field label="Phone"><input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="Role" hint={{ ADMIN: 'Sees everything and manages people.', MANAGER: 'Sees all leads, calls, recordings and locations.', EXECUTIVE: 'Sees only their own leads and calls.' }[role]}>
          <select className="input" value={role} disabled={self} onChange={(e) => setRole(e.target.value as Role)}>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
        </Field>
        <button className="btn btn-primary w-full" disabled={busy}>{person ? 'Save' : 'Add person'}</button>
        {person && !self && (
          <div className="border-t border-line pt-4">
            <p className="mb-3 text-sm text-muted">{person.active ? 'Turning off access signs them out of the CRM and stops tracking on their phone. Their leads and calls stay.' : 'They can sign in again with their old password.'}</p>
            <button type="button" className={`btn w-full ${person.active ? 'text-bad' : ''}`} disabled={busy} onClick={toggle}>{person.active ? 'Turn off access' : 'Turn on access'}</button>
          </div>
        )}
      </form>
    </Dialog>
  );
}
