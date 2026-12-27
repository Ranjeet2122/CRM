import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  CALL_STATUS_LABEL, DISPOSITION_LABEL, STAGE_LABEL, type CallStatus, type Disposition, type Stage,
} from '../../shared/types';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { dismissed, type Toast } from '../app/toastSlice';
import { RoomImage } from './Rooms';

/** Nothing here yet. The empty room says it without words. */
export function Empty({ title, children, small }: { title: string; children?: ReactNode; small?: boolean }) {
  return (
    <div className={`px-6 text-center ${small ? 'py-6' : 'py-10'}`}>
      <RoomImage level={0} className={`mx-auto mb-3 h-auto ${small ? 'w-20' : 'w-32'}`} />
      <p className="font-display text-lg leading-tight font-bold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

/** Grey shapes the size of what is coming, so nothing jumps when it arrives. */
export const Skeleton = ({ className = '' }: { className?: string }) => <span aria-hidden="true" className={`skeleton block ${className}`} />;
export function RowsSkeleton({ rows = 8, label, tall }: { rows?: number; label: string; tall?: boolean }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`flex items-center gap-4 px-4 ${tall ? 'h-17' : 'h-15'}`}>
          <Skeleton className="size-9 shrink-0 rounded-xl" /><Skeleton className={`h-4 ${['w-40', 'w-32', 'w-48'][i % 3]}`} />
          <Skeleton className="hidden h-4 w-28 sm:block" /><Skeleton className="ml-auto h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

const AVATAR = ['bg-brand text-white', 'bg-sun text-night', 'bg-[#b9b2fb] text-night', 'bg-night text-white', 'bg-[#ffe39a] text-night'];
export function Avatar({ name, big }: { name: string; big?: boolean }) {
  const n = [...name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  const letters = name.split(/\s+/).filter(Boolean);
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center font-bold ${big ? 'size-12 rounded-2xl' : 'size-9 rounded-xl text-xs'} ${AVATAR[n % AVATAR.length]}`}>
      {(letters[0]?.[0] ?? '?').toUpperCase()}{letters.length > 1 ? letters.at(-1)![0]!.toUpperCase() : ''}
    </span>
  );
}

export function ErrorNote({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">
      <CircleAlert className="size-4" />{text}<button className="font-semibold underline" onClick={retry}>Try again</button>
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-3xl leading-none font-extrabold sm:text-4xl">{title}</h1>{sub && <p className="mt-1 text-sm text-muted">{sub}</p>}</div>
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
      className="m-auto max-h-[92dvh] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-3xl p-0 text-ink shadow-lift backdrop:bg-night/60 backdrop:backdrop-blur-xs">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <h2 className="text-xl font-bold">{title}</h2>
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
    <div className="flex items-center gap-2.5 rounded-xl bg-night px-4 py-3 text-sm font-medium text-white shadow-lg">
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
