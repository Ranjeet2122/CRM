import { CircleAlert, CircleCheck, LoaderCircle, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  CALL_STATUS_LABEL, DISPOSITION_LABEL, STAGE_LABEL, type CallStatus, type Disposition, type Stage,
} from '../../shared/types';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { dismissed, type Toast } from '../app/toastSlice';

export function Spinner({ label }: { label: string }) {
  return <p role="status" className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><LoaderCircle className="size-4 animate-spin" />{label}</p>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="px-6 py-14 text-center"><p className="font-semibold">{title}</p>{children && <div className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</div>}</div>;
}

export function ErrorNote({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">
      <CircleAlert className="size-4" />{text}<button className="font-semibold underline" onClick={retry}>Try again</button>
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold tracking-tight">{title}</h1>{sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block text-sm font-semibold"><span className="mb-1.5 block">{label}</span>{children}{hint && <span className="mt-1 block font-normal text-muted">{hint}</span>}</label>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="m-auto max-h-[92dvh] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl p-0 text-ink backdrop:bg-night/50">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" aria-label="Close" className="grid size-10 place-items-center rounded-lg hover:bg-paper" onClick={() => ref.current?.close()}><X className="size-5" /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

const pill = 'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap';
const tones = { good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', brand: 'bg-brand-soft text-brand-dark', plain: 'bg-paper text-muted' };
export function Pill({ tone = 'plain', children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={`${pill} ${tones[tone]}`}>{children}</span>;
}
export const StagePill = ({ stage }: { stage: Stage }) => (
  <Pill tone={stage === 'WON' ? 'good' : stage === 'LOST' ? 'plain' : stage === 'NEW' ? 'warn' : 'brand'}>{STAGE_LABEL[stage]}</Pill>
);
export const CallPill = ({ status }: { status: CallStatus }) => (
  <Pill tone={status === 'CONNECTED' ? 'good' : status === 'MISSED' ? 'bad' : 'warn'}>{CALL_STATUS_LABEL[status]}</Pill>
);
export const dispositionLabel = (d?: Disposition | null) => (d ? DISPOSITION_LABEL[d] : null);

function ToastRow({ t }: { t: Toast }) {
  const dispatch = useAppDispatch();
  useEffect(() => { const h = setTimeout(() => dispatch(dismissed(t.id)), t.tone === 'bad' ? 7000 : 3500); return () => clearTimeout(h); }, [dispatch, t]);
  const Icon = t.tone === 'bad' ? CircleAlert : CircleCheck;
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-night px-4 py-3 text-sm font-medium text-white shadow-lg">
      <Icon className={`size-4 shrink-0 ${t.tone === 'bad' ? 'text-red-300' : 'text-sun'}`} />{t.text}
      <button aria-label="Dismiss" className="-mr-1 ml-auto p-1 opacity-70 hover:opacity-100" onClick={() => dispatch(dismissed(t.id))}><X className="size-4" /></button>
    </div>
  );
}
export function Toasts() {
  const toasts = useAppSelector((s) => s.toasts);
  const ref = useRef<HTMLDivElement>(null);
  // A popover sits above open dialogs, so messages are never hidden behind one.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return <div ref={ref} popover="manual" role="status" className="fixed inset-auto right-4 bottom-4 left-4 m-0 space-y-2 border-0 bg-transparent p-0 sm:left-auto sm:w-96">{toasts.map((t) => <ToastRow key={t.id} t={t} />)}</div>;
}
