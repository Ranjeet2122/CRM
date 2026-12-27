/**
 * The CRM's own picture of a sale: an empty flat that gets furnished as the lead moves on.
 * Level 0 is a bare shell (New), level 5 a finished, lit home (Won).
 */
import {
  BoxGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const cache = new Map<string, Material>();
function paint(color: string, o: { rough?: number; glow?: number; alpha?: number } = {}) {
  const key = `${color}${JSON.stringify(o)}`;
  let m = cache.get(key);
  if (!m) {
    m = new MeshStandardMaterial({
      color, roughness: o.rough ?? 0.75, emissive: new Color(color), emissiveIntensity: o.glow ?? 0, transparent: o.alpha != null, opacity: o.alpha ?? 1,
    });
    cache.set(key, m);
  }
  return m;
}

type V3 = [number, number, number];
function piece(geo: BufferGeometry, mat: Material, at: V3, turn: V3 = [0, 0, 0]) {
  const m = new Mesh(geo, mat);
  m.position.set(...at);
  m.rotation.set(...turn);
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** Sits on the floor at y = 0 unless lifted. */
const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Material, r = 0.03) =>
  piece(r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new BoxGeometry(w, h, d), mat, [x, y + h / 2, z]);
const pole = (r: number, h: number, x: number, y: number, z: number, mat: Material, turn?: V3) => piece(new CylinderGeometry(r, r, h, 14), mat, [x, y + h / 2, z], turn);

function group(at: V3, parts: Object3D[], turn = 0) {
  const g = new Group();
  g.position.set(...at);
  g.rotation.y = turn;
  g.add(...parts);
  return g;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,214,102,.85)');
  g.addColorStop(1, 'rgba(255,214,102,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
let halo: Material | undefined;
const haloAt = (size: number, at: V3, turn: V3 = [0, 0, 0]) => {
  halo ??= new MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, side: DoubleSide });
  const m = new Mesh(new PlaneGeometry(size, size), halo);
  m.position.set(...at);
  m.rotation.set(...turn);
  return m;
};

const S = 3; // floor size
const H = 2.1; // wall height
const T = 0.14; // wall thickness
const INDIGO = '#4f46e5';
const YELLOW = '#ffc933';
const CHARCOAL = '#2b2942';
const WOOD = '#c98a4b';
const CREAM = '#fff1d6';

/** Everything in a room, in the order it arrives. Each part is one step of the drop-in animation. */
export function buildRoom(level: number): { room: Group; parts: Object3D[] } {
  const room = new Group();
  const parts: Object3D[] = [];
  const add = (o: Object3D) => { parts.push(o); room.add(o); };
  const done = level >= 5;
  const wall = [paint('#8d88b5'), paint('#a7a0ea'), paint('#a7a0ea'), paint('#beb7f6'), paint('#d8d3ff'), paint(CREAM)][level]!;
  const side = [paint('#7b76a6'), paint('#8f86e6'), paint('#8f86e6'), paint('#a49cf0'), paint('#7a70f0'), paint(INDIGO)][level]!;

  add(box(S + T, 0.2, S + T, 0, -0.2, 0, paint(level >= 3 ? '#3b3566' : '#5c5788'), 0.05));
  if (level >= 3) {
    const plank = [paint(WOOD), paint('#d79a5a'), paint('#bd7f42')];
    add(group([T / 2, 0, T / 2], Array.from({ length: 8 }, (_, i) => box(S - 0.02, 0.05, S / 8 - 0.015, 0, 0, -S / 2 + (i + 0.5) * (S / 8), plank[(i * 7) % 3]!, 0))));
  }
  // Back wall with a window, left wall solid.
  const wx = 0.45;
  add(group([0, 0, -S / 2], [
    box(wx - 0.55 + S / 2 - T / 2, H, T, (wx - 0.55 - S / 2 + T / 2) / 2, 0, 0, wall, 0),
    box(S / 2 - wx - 0.55 + T / 2, H, T, (S / 2 + wx + 0.55 + T / 2) / 2, 0, 0, wall, 0),
    box(1.1, 0.75, T, wx, 0, 0, wall, 0),
    box(1.1, H - 1.65, T, wx, 1.65, 0, wall, 0),
    box(1.1, 0.9, 0.03, wx, 0.75, 0, paint(done ? '#ffe39a' : level ? '#c9d4ff' : '#4a4678', { glow: done ? 0.55 : level ? 0.18 : 0 }), 0),
    ...(level >= 1 ? [box(1.2, 0.06, T + 0.08, wx, 0.72, 0.02, paint('#ffffff'), 0.02), box(0.05, 0.9, 0.07, wx, 0.75, 0.02, paint('#ffffff'), 0), box(1.1, 0.05, 0.07, wx, 1.18, 0.02, paint('#ffffff'), 0)] : []),
  ]));
  add(box(T, H, S + T, -S / 2, 0, 0, side, 0));

  if (level === 0) {
    add(group([0.35, 0, 0.35], [box(0.7, 0.55, 0.6, 0, 0, 0, paint(WOOD)), box(0.14, 0.56, 0.62, 0, 0, 0, paint('#e6b783'), 0)], 0.35));
    add(group([-0.6, 0, 0.7], [box(0.45, 0.35, 0.42, 0, 0, 0, paint('#b87a3f'))], -0.3));
  }
  if (level >= 1) {
    // A door: someone opened up.
    add(group([-S / 2 + T / 2 + 0.03, 0, 0.75], [
      box(0.05, 1.62, 0.86, 0, 0, 0, paint('#ffffff'), 0.02), box(0.08, 1.52, 0.72, 0.01, 0, 0, paint(done ? CHARCOAL : INDIGO), 0.02),
      piece(new SphereGeometry(0.05, 12, 10), paint(YELLOW, { rough: 0.3 }), [0.09, 0.75, -0.25]),
    ]));
  }
  if (level === 1) {
    // A phone on a stool: the first conversation.
    add(group([0.3, 0, 0.2], [
      pole(0.42, 0.09, 0, 0.55, 0, paint(YELLOW)), ...[0, 1, 2].map((i) => pole(0.035, 0.56, Math.cos(i * 2.1) * 0.27, 0, Math.sin(i * 2.1) * 0.27, paint(CHARCOAL))),
      box(0.26, 0.04, 0.46, 0, 0.64, 0, paint(CHARCOAL), 0.02), box(0.21, 0.012, 0.38, 0, 0.68, 0, paint('#c9d4ff', { glow: 0.7 }), 0),
    ], 0.5));
  }
  if (level === 2) {
    // Measuring up.
    const rail = paint(YELLOW);
    add(group([-0.55, 0, -0.55], [
      ...[-0.24, 0.24].flatMap((x) => [pole(0.03, 1.65, x, -0.02, 0.2, rail, [-0.2, 0, 0]), pole(0.03, 1.6, x, 0, -0.2, paint(CHARCOAL), [0.2, 0, 0])]),
      ...[0.3, 0.6, 0.9, 1.2].map((y) => box(0.5, 0.04, 0.12, 0, y, 0.36 - y * 0.2, rail, 0.01)), box(0.5, 0.05, 0.2, 0, 1.58, 0.02, rail, 0.01),
    ], 0.6));
    add(group([0.3, 0, 0.85], [
      box(2, 0.015, 0.14, 0, 0.005, 0, rail, 0), ...Array.from({ length: 9 }, (_, i) => box(0.02, 0.02, i % 2 ? 0.07 : 0.14, -0.9 + i * 0.225, 0.005, 0, paint(CHARCOAL), 0)),
      box(0.3, 0.24, 0.26, 1.02, 0, 0, paint(CHARCOAL), 0.06),
    ]));
  }
  const cabinet = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Material): Object3D => {
    if (level !== 3) return box(w, h, d, x, y, z, mat);
    // A quotation: the furniture exists on paper.
    const ghost = box(w, h, d, x, y, z, paint('#c7c1ff', { alpha: 0.28 }), 0);
    ghost.castShadow = false;
    ghost.add(new LineSegments(new EdgesGeometry(new BoxGeometry(w, h, d)), new LineBasicMaterial({ color: '#ffffff' })));
    return ghost;
  };
  if (level >= 3) {
    const front = paint(done ? CHARCOAL : '#5a51e8');
    add(group([-0.85, 0.05, -1.12], [cabinet(1.0, 1.75, 0.55, 0, 0, 0, front), ...(level > 3 ? [box(0.012, 1.65, 0.02, 0, 0.05, 0.28, paint('#d8d3ff'), 0), box(0.03, 0.4, 0.04, -0.08, 0.7, 0.29, paint(YELLOW), 0.01), box(0.03, 0.4, 0.04, 0.08, 0.7, 0.29, paint(YELLOW), 0.01)] : [])]));
if (level === 3) add(group([0.55, 0.05, -0.95], [cabinet(1.5, 0.34, 0.75, 0, 0, 0, front), cabinet(1.5, 0.4, 0.2, 0, 0.34, -0.27, front)]));
  }
  if (level === 3) add(group([0.35, 0.06, 0.55], [box(1.25, 0.02, 0.9, 0, 0, 0, paint('#ffffff'), 0), box(1.13, 0.01, 0.78, 0, 0.018, 0, paint(INDIGO), 0), ...[[0.7, 0.03, 0, -0.2], [0.03, 0.4, -0.35, 0], [0.7, 0.03, 0, 0.2], [0.03, 0.4, 0.35, 0], [0.4, 0.03, 0.15, 0]].map(([w, d, x, z]) => box(w!, 0.01, d!, x!, 0.026, z!, paint('#ffffff'), 0))], 0.25));
  if (level >= 4) {
    add(piece(new CylinderGeometry(1.0, 1.0, 0.03, 48), paint(done ? '#fff7e6' : '#b9b2fb'), [0.45, 0.065, 0.45]));
    const cloth = paint(done ? YELLOW : '#8d86f3', { rough: 0.95 });
    const cushion = (x: number, color: string) => piece(new RoundedBoxGeometry(0.36, 0.34, 0.15, 3, 0.07), paint(color), [x, 0.56, -0.08], [-0.25, 0, 0]);
    add(group([0.52, 0.05, -0.95], [
      box(1.6, 0.32, 0.78, 0, 0.09, 0, cloth, 0.09), box(1.6, 0.72, 0.22, 0, 0.09, -0.29, cloth, 0.09), box(0.2, 0.5, 0.78, -0.72, 0.09, 0, cloth, 0.08), box(0.2, 0.5, 0.78, 0.72, 0.09, 0, cloth, 0.08),
      ...[-0.7, 0.7].map((x) => box(0.07, 0.1, 0.6, x, 0, 0, paint(CHARCOAL), 0)),
      ...(done ? [cushion(-0.42, INDIGO), cushion(0.42, '#ffffff')] : []),
    ]));
  }
  if (done) {
    add(group([0.45, 0.08, 0.45], [
      pole(0.42, 0.05, 0, 0.34, 0, paint('#ffffff')), pole(0.05, 0.34, 0, 0, 0, paint(CHARCOAL)), pole(0.24, 0.03, 0, 0, 0, paint(CHARCOAL)),
      pole(0.06, 0.1, 0.2, 0.39, 0.1, paint(INDIGO)), box(0.3, 0.05, 0.2, -0.1, 0.39, 0, paint(INDIGO), 0.01), box(0.26, 0.04, 0.18, -0.1, 0.44, 0, paint(YELLOW), 0.01),
    ]));
    add(group([1.22, 0.05, -0.18], [
      piece(new CylinderGeometry(0.2, 0.14, 0.32, 18), paint('#ffffff'), [0, 0.16, 0]),
      ...Array.from({ length: 9 }, (_, i) => piece(new ConeGeometry(0.1, 0.72, 5), paint(i % 2 ? '#2f9e6b' : '#48b985'), [Math.cos(i * 0.7) * 0.14, 0.62, Math.sin(i * 0.7) * 0.14], [Math.sin(i * 0.7) * 0.42, 0, -Math.cos(i * 0.7) * 0.42])),
    ]));
    add(group([-S / 2 + T / 2 + 0.03, 1.0, -0.42], [box(0.05, 0.62, 0.62, 0, 0, 0, paint('#ffffff'), 0.01), box(0.06, 0.5, 0.5, 0.005, 0.06, 0, paint(YELLOW), 0), piece(new CircleGeometry(0.15, 24), paint(CHARCOAL), [0.045, 0.31, 0], [0, Math.PI / 2, 0])]));
    // The lamp comes last: the lights go on.
    add(group([0.45, 0, 0.45], [
      pole(0.012, 0.7, 0, 1.98, 0, paint(CHARCOAL)), piece(new ConeGeometry(0.34, 0.3, 28, 1, true), paint(YELLOW), [0, 1.86, 0]),
      piece(new SphereGeometry(0.11, 16, 12), paint('#fff3c4', { glow: 1.6 }), [0, 1.68, 0]), haloAt(2.6, [0, 0.085, 0], [-Math.PI / 2, 0, 0]),
    ]));
  }
  return { room, parts };
}
