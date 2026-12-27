import { useState } from 'react';
import { csvToLeads } from '../../../shared/csv';
import type { ImportJob, ImportResult, LeadInput } from '../../../shared/types';
import { call } from '../../api/client';
import { useAction, useAppDispatch, useAppSelector } from '../../app/hooks';
import { Dialog, Field } from '../../components/ui';
import { fetchLeads } from './leadsSlice';

const BATCH = 200;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The server does the work in the background. This only asks now and then whether it is finished. */
async function finished(job: ImportJob): Promise<ImportResult> {
  for (let tries = 0; tries < 90; tries++) {
    if (job.status === 'DONE') return job.result!;
    if (job.status === 'FAILED') throw new Error('Some leads could not be imported. Import the file again: leads already added are skipped.');
    await wait(Math.min(400 + tries * 200, 2000));
    job = await call('importStatus', { id: job.id });
  }
  throw new Error('The import is still running. Check the Leads page in a few minutes.');
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const execs = useAppSelector((s) => s.team.items).filter((e) => e.active && e.role === 'EXECUTIVE');
  const { busy, run } = useAction();
  const [rows, setRows] = useState<LeadInput[]>([]);
  const [ids, setIds] = useState<string[]>(execs.map((e) => e.id));
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<ImportResult>();

  const pick = (file?: File) => { setRows([]); if (file) run(async () => setRows(csvToLeads(await file.text()))); };
  const start = () => run(async () => {
    const total = { created: 0, duplicates: 0, invalid: 0 };
    try {
      for (let i = 0; i < rows.length; i += BATCH) {
        // Rotate who goes first, so small batches still share leads evenly.
        const shift = i / BATCH % ids.length;
        const r = await finished(await call('queueImport', { rows: rows.slice(i, i + BATCH), ownerIds: [...ids.slice(shift), ...ids.slice(0, shift)] }));
        total.created += r.created; total.duplicates += r.duplicates; total.invalid += r.invalid;
        setDone(Math.min(i + BATCH, rows.length));
      }
      setResult(total);
    } finally { dispatch(fetchLeads()); }
  });

  return (
    <Dialog title="Import leads" onClose={onClose}>
      {result ? (
        <div className="space-y-4">
          <p className="text-lg font-bold">{result.created} leads added</p>
          <p className="text-sm text-muted">{result.duplicates} skipped because the number is already in the CRM or repeated in the file. {result.invalid} skipped because the name or phone was missing or wrong.</p>
          <button className="btn btn-primary w-full" onClick={onClose}>Done</button>
        </div>
      ) : (
        <div className="space-y-5">
          <Field label="CSV file" hint="Needs Name and Phone columns. Email, City, Source, Requirement and Value are optional. In Excel, choose Save as, then CSV.">
            <input className="input py-1.5" type="file" accept=".csv,text/csv" onChange={(e) => pick(e.target.files?.[0])} />
          </Field>
          <fieldset><legend className="mb-1.5 text-sm font-semibold">Share equally between</legend>
            {execs.map((e) => (
              <label key={e.id} className="flex min-h-10 items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand" checked={ids.includes(e.id)}
                onChange={(ev) => setIds(ev.target.checked ? [...ids, e.id] : ids.filter((x) => x !== e.id))} />{e.name}</label>
            ))}
            {!execs.length && <p className="text-sm text-muted">Add a sales executive on the Team page first.</p>}
          </fieldset>
          <button className="btn btn-primary w-full" disabled={busy || !rows.length || !ids.length} onClick={start}>
            {busy && rows.length ? `Importing ${done} of ${rows.length}` : rows.length ? `Import ${rows.length} leads` : 'Import leads'}
          </button>
        </div>
      )}
    </Dialog>
  );
}
