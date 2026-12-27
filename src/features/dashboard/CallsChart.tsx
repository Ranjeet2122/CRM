import { useState } from 'react';
import type { Bucket } from '../../../shared/stats';

const H = 200;
function niceMax(n: number) {
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000]) if (n <= step * 4) return { max: step * 4, step };
  return { max: n, step: n / 4 };
}

export function CallsChart({ data }: { data: Bucket[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const { max, step } = niceMax(Math.max(1, ...data.map((d) => d.connected + d.other)));
  const every = Math.ceil(data.length / 7);
  const h = (n: number) => (n / max) * H;
  return (
    <figure>
      <div className="flex gap-4 text-sm text-muted">
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-series-connected" />Connected</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-series-other" />Not connected</span>
      </div>
      <div className="relative mt-5 ml-8" style={{ height: H }} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="absolute inset-x-0 border-t border-line" style={{ bottom: h(i * step) }}>
            <span className="absolute -top-2 right-full pr-2 text-xs text-muted tabular-nums">{i * step}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {data.map((d, i) => (
            <div key={i} className={`relative flex flex-1 flex-col items-center justify-end ${hover === i ? 'bg-ink/4' : ''}`}
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              {d.other > 0 && <div className="w-3/5 max-w-6 rounded-t bg-series-other" style={{ height: h(d.other), marginBottom: d.connected ? 2 : 0 }} />}
              {d.connected > 0 && <div className={`w-3/5 max-w-6 bg-series-connected ${d.other ? '' : 'rounded-t'}`} style={{ height: h(d.connected) }} />}
              {hover === i && (
                <div className={`pointer-events-none absolute top-0 z-10 w-40 rounded-xl bg-night p-3 text-xs text-white shadow-lg ${i > data.length / 2 ? 'right-full mr-1' : 'left-full ml-1'}`}>
                  <p className="mb-1 font-semibold">{d.label}</p>
                  <p className="flex justify-between"><span>Connected</span><b className="tabular-nums">{d.connected}</b></p>
                  <p className="flex justify-between"><span>Not connected</span><b className="tabular-nums">{d.other}</b></p>
                </div>
              )}
              {i % every === 0 && <span className="absolute top-full pt-2 text-xs whitespace-nowrap text-muted">{d.label}</span>}
            </div>
          ))}
        </div>
      </div>
      <details className="mt-9 text-sm">
        <summary className="w-fit cursor-pointer font-semibold text-brand">Show as table</summary>
        <table className="mt-2 w-full max-w-md tabular-nums">
          <thead><tr>{['When', 'Connected', 'Not connected'].map((t) => <th key={t} className="py-1 text-left text-xs text-muted">{t}</th>)}</tr></thead>
          <tbody>{data.map((d, i) => <tr key={i} className="border-t border-line"><td className="py-1">{d.label}</td><td>{d.connected}</td><td>{d.other}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
