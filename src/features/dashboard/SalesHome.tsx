import type { ReactNode } from 'react';
import { STAGE_LABEL, STAGES, type Lead, type Stage } from '../../../shared/types';
import { useAppSelector } from '../../app/hooks';
import { formatMoneyShort } from '../../components/format';
import { Link } from '../../components/Link';
import { StagePhoto } from '../../components/StagePhoto';
import { leadSelectors } from '../leads/leadsSlice';

const PATH = STAGES.filter((s) => s !== 'LOST');
const worth = (leads: Lead[]) => leads.reduce((s, l) => s + (l.value ?? 0), 0);

/** The sales pipeline: one photo, a lead count and a value for each stage. */
export function SalesHome({ title, sub }: { title: string; sub: ReactNode }) {
  const leads = useAppSelector(leadSelectors.selectAll);
  const loaded = useAppSelector((s) => s.leads.loaded);
  const of = (stage: Stage) => leads.filter((l) => l.stage === stage);
  const open = leads.filter((l) => l.stage !== 'WON' && l.stage !== 'LOST');
  const facts = [['Open leads', loaded ? formatMoneyShort(worth(open)) : '–'], ['Won', loaded ? formatMoneyShort(worth(of('WON'))) : '–'], ['Lost', loaded ? `${of('LOST').length}` : '–']];

  return (
    <section aria-label="Sales pipeline">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div><h1 className="text-3xl leading-tight font-bold sm:text-4xl">{title}</h1><p className="mt-1 text-muted">{sub}</p></div>
        <dl className="flex gap-7 sm:gap-10">
          {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-2xl leading-tight font-bold">{v}</dd></div>)}
        </dl>
      </header>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {PATH.map((stage) => {
          const mine = of(stage);
          return (
            <li key={stage}>
              <Link to={`/leads?stage=${stage}`} className="card group block overflow-hidden transition-shadow hover:shadow-lift">
                <span className="block overflow-hidden"><StagePhoto stage={stage} className="aspect-4/3 w-full transition-transform duration-300 group-hover:scale-104" /></span>
                <span className="block p-3 sm:p-4">
                  <span className="block text-sm font-semibold">{STAGE_LABEL[stage]}</span>
                  <span className="mt-1 flex items-baseline justify-between gap-2"><b className="text-2xl leading-none font-bold">{loaded ? mine.length : '–'}</b><span className="text-sm text-muted">{loaded ? formatMoneyShort(worth(mine)) : ' '}</span></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
