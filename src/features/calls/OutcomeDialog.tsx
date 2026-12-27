import { useState, type FormEvent } from 'react';
import { DISPOSITION_LABEL, DISPOSITIONS, STAGE_LABEL, STAGES, type Call, type Disposition, type Lead, type Stage } from '../../../shared/types';
import { useAction, useAppDispatch } from '../../app/hooks';
import { fromInput, toInput } from '../../components/format';
import { Dialog, Field } from '../../components/ui';
import { logOutcome } from '../leads/leadsSlice';

export function OutcomeDialog({ lead, call, onClose }: { lead: Lead; call?: Call | null; onClose: (saved: boolean) => void }) {
  const dispatch = useAppDispatch();
  const { busy, run } = useAction();
  const [disposition, setDisposition] = useState<Disposition | null>(call?.disposition ?? null);
  const [note, setNote] = useState(call?.note ?? '');
  const [stage, setStage] = useState<Stage>(lead.stage);
  const [follow, setFollow] = useState(toInput(lead.nextFollowUpAt));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(() => dispatch(logOutcome({
      leadId: lead.id, callId: call?.id, disposition, note, stage, nextFollowUpAt: fromInput(follow),
    })).unwrap(), 'Saved');
    if (ok) onClose(true);
  };
  return (
    <Dialog title={call ? `Call with ${lead.name}` : `Update ${lead.name}`} onClose={() => onClose(false)}>
      <form className="space-y-4" onSubmit={submit}>
        <fieldset><legend className="mb-1.5 text-sm font-semibold">What happened?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DISPOSITIONS.map((d) => (
              <button key={d} type="button" aria-pressed={d === disposition} onClick={() => setDisposition(d === disposition ? null : d)}
                className={`btn px-2 ${d === disposition ? 'btn-primary' : ''}`}>{DISPOSITION_LABEL[d]}</button>
            ))}
          </div>
        </fieldset>
        <Field label="Note"><textarea className="input" rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Stage"><select className="input" value={stage} onChange={(e) => setStage(e.target.value as Stage)}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></Field>
          <Field label="Next follow-up"><input className="input" type="datetime-local" value={follow} onChange={(e) => setFollow(e.target.value)} /></Field>
        </div>
        <button className="btn btn-primary w-full" disabled={busy}>Save</button>
      </form>
    </Dialog>
  );
}
