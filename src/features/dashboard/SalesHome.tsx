import { useEffect, useRef, useState, type ReactNode } from 'react';
import { STAGE_LABEL, STAGES, type Lead, type Stage } from '../../../shared/types';
import { useAppSelector } from '../../app/hooks';
import { formatMoneyShort } from '../../components/format';
import { Link } from '../../components/Link';
import { RoomImage, Rooms3D, STAGE_LEVEL } from '../../components/Rooms';
import { leadSelectors } from '../leads/leadsSlice';

const PATH = STAGES.filter((s) => s !== 'LOST');
const worth = (leads: Lead[]) => leads.reduce((s, l) => s + (l.value ?? 0), 0);

/** The sales pipeline as six homes, from an empty flat to a finished one. Every number is also plain text. */
export function SalesHome({ title, sub }: { title: string; sub: ReactNode }) {
  const leads = useAppSelector(leadSelectors.selectAll);
  const loaded = useAppSelector((s) => s.leads.loaded);
  const [active, setActive] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [cols, setCols] = useState(6);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const size = new ResizeObserver(([e]) => setCols(e!.contentRect.width >= 860 ? 6 : 3));
    size.observe(grid.current!);
    return () => size.disconnect();
  }, []);
  const of = (stage: Stage) => leads.filter((l) => l.stage === stage);
  const open = leads.filter((l) => l.stage !== 'WON' && l.stage !== 'LOST');
  const facts = [['Open leads', loaded ? formatMoneyShort(worth(open)) : '–'], ['Won', loaded ? formatMoneyShort(worth(of('WON'))) : '–'], ['Lost', loaded ? `${of('LOST').length}` : '–']];

  return (
    <section className="night overflow-hidden rounded-3xl shadow-lift" aria-label="Sales pipeline">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 px-5 pt-6 sm:px-8 sm:pt-8">
        <div><h1 className="text-4xl leading-none font-extrabold sm:text-5xl">{title}</h1><p className="mt-2 text-white/75">{sub}</p></div>
        <dl className="flex gap-7 sm:gap-10">
          {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-white/70">{k}</dt><dd className={`font-display text-2xl leading-tight font-bold sm:text-3xl ${k === 'Won' ? 'text-sun' : ''}`}>{v}</dd></div>)}
        </dl>
      </header>
      <div ref={grid} className="@container relative mx-1 mt-1 mb-4 sm:mx-4">
        <Rooms3D levels={PATH.map((s) => STAGE_LEVEL[s])} cols={cols} cell={4.7} labelHeight={64} stairs active={active} onReady={() => setReady(true)} />
        <ul className="relative grid grid-cols-3 @min-[860px]:grid-cols-6">
          {PATH.map((stage, i) => {
            const mine = of(stage);
            return (
              <li key={stage}>
                <Link to={`/leads?stage=${stage}`} className="flex h-48 flex-col items-center rounded-2xl pb-2 text-center @min-[520px]:h-68 @min-[860px]:h-66"
                  onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
                  <span className="grid min-h-0 flex-1 place-items-center"><RoomImage level={STAGE_LEVEL[stage]} className={`h-full w-auto max-w-full object-contain transition-opacity duration-300 ${ready ? 'opacity-0' : ''}`} /></span>
                  <span className="h-16">
                    <span className="flex items-baseline justify-center gap-1.5 sm:gap-2"><b className={`font-display text-2xl leading-none font-extrabold sm:text-3xl ${stage === 'WON' ? 'text-sun' : ''}`}>{loaded ? mine.length : '–'}</b><span className="text-xs font-semibold sm:text-sm">{STAGE_LABEL[stage]}</span></span>
                    <span className="text-sm text-white/70">{loaded ? formatMoneyShort(worth(mine)) : ' '}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
