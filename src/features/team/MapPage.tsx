import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { LOCATION_RETENTION_DAYS } from '../../../shared/config';
import { addDays, dayOf } from '../../../shared/time';
import type { LocationPoint } from '../../../shared/types';
import { call } from '../../api/client';
import { useAppSelector, useRefresh } from '../../app/hooks';
import { ago, formatTime } from '../../components/format';
import { Avatar, Empty, ErrorNote, PageHead } from '../../components/ui';

/** Leaflet popups take HTML, so names go in as text nodes and can never inject markup. */
const label = (text: string) => { const el = document.createElement('span'); el.textContent = text; return el; };

export default function MapPage() {
  const team = useAppSelector((s) => s.team.items);
  const people = team.filter((e) => e.active && e.lastLat != null && e.lastLng != null);
  const today = dayOf(Date.now());
  const [who, setWho] = useState<string | null>(null);
  const [day, setDay] = useState(today);
  const [trail, setTrail] = useState<LocationPoint[]>([]);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ m: L.Map; layer: L.LayerGroup } | null>(null);
  const framed = useRef('');
  const request = useRef(0);

  const load = () => {
    const n = ++request.current;
    if (!who) { setTrail([]); setError(''); return; }
    call('locations', { employeeId: who, day }).then(
      (p) => { if (n === request.current) { setTrail(p); setError(''); } },
      (e: Error) => { if (n === request.current) { setTrail([]); setError(e.message); } });
  };
  useRefresh(load, [who, day]);

  useEffect(() => {
    const m = L.map(box.current!).setView([20.6, 78.9], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
    map.current = { m, layer: L.layerGroup().addTo(m) };
    framed.current = '';
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!map.current) return;
    const { m, layer } = map.current;
    layer.clearLayers();
    const pts: L.LatLngTuple[] = who ? trail.map((p) => [p.lat, p.lng]) : people.map((e) => [e.lastLat!, e.lastLng!]);
    if (who) {
      L.polyline(pts, { color: '#342d71', weight: 3 }).addTo(layer);
      trail.forEach((p, i) => L.circleMarker([p.lat, p.lng], {
        radius: i === trail.length - 1 ? 8 : 5, color: '#fff', weight: 2, fillColor: i === trail.length - 1 ? '#d9b800' : '#342d71', fillOpacity: 1,
      }).bindTooltip(label(formatTime(p.at))).addTo(layer));
    } else {
      people.forEach((e) => L.circleMarker([e.lastLat!, e.lastLng!], { radius: 9, color: '#fff', weight: 2, fillColor: e.onDuty ? '#342d71' : '#8f8da3', fillOpacity: 1 })
        .bindTooltip(label(e.name), { permanent: true, direction: 'top', offset: [0, -8] }).on('click', () => setWho(e.id)).addTo(layer));
    }
    // Move the view only when the selection changes, not on every refresh.
    const key = `${who}/${day}`;
    if (pts.length && framed.current !== key) { m.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 15 }); framed.current = key; }
  }, [who, day, trail, team]);

  return (
    <>
      <PageHead title="Live map" sub={`Location is shared only while someone is on duty, and kept for ${LOCATION_RETENTION_DAYS} days.`}>
        {who && <input aria-label="Day" type="date" className="input w-auto" value={day} max={today} min={addDays(today, -LOCATION_RETENTION_DAYS)} onChange={(e) => e.target.value && setDay(e.target.value)} />}
      </PageHead>
      {error && <ErrorNote text={error} retry={load} />}
      <div className="grid gap-5 lg:grid-cols-[17rem_1fr]">
        <div className="card self-start overflow-hidden">
          <button aria-pressed={!who} className={`min-h-11 w-full px-4 text-left text-sm font-semibold ${!who ? 'bg-brand-soft text-brand-dark' : 'hover:bg-paper'}`} onClick={() => setWho(null)}>Everyone</button>
          {people.map((e) => (
            <button key={e.id} aria-pressed={who === e.id} onClick={() => setWho(e.id)} className={`flex w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left text-sm ${who === e.id ? 'bg-brand-soft' : 'hover:bg-paper'}`}>
              <Avatar name={e.name} /><span className="flex-1"><b className="block">{e.name}</b><span className="text-xs text-muted">{e.onDuty ? 'On duty' : 'Off duty'}, seen {ago(e.lastLocationAt).toLowerCase()}</span></span>
            </button>
          ))}
          {!people.length && <Empty small title="No locations yet">People appear after they start their day in the phone app.</Empty>}
        </div>
        <div>
          <div ref={box} className="card h-[60dvh] min-h-96 overflow-hidden" />
          {who && !trail.length && !error && <p className="mt-2 text-sm text-muted">No location recorded on this day.</p>}
        </div>
      </div>
    </>
  );
}
