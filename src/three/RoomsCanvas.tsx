import { useEffect, useRef } from 'react';
import {
  DirectionalLight, Group, HemisphereLight, Mesh, NeutralToneMapping, OrthographicCamera, PCFSoftShadowMap, PlaneGeometry, Scene, ShadowMaterial, WebGLRenderer,
} from 'three';
import { buildRoom } from './rooms';

interface Props {
  /** How finished each room is, 0 to 5, in grid order. */
  levels: number[];
  cols: number;
  /** Space kept free under each room for its label, in pixels. */
  labelHeight?: number;
  /** World units across one grid cell. Smaller means a bigger room. */
  cell?: number;
  /** Each room stands a little higher than the one before. */
  stairs?: boolean;
  /** Furnishes the room piece by piece when it first appears. */
  assemble?: boolean;
  /** The room that is lifted up. */
  active?: number | null;
  onReady?: () => void;
}

const RIGHT = Math.SQRT1_2; // moving along (1, 0, -1) goes straight right on screen
const ease = (t: number) => 1 - (1 - t) ** 3;
const drop = (t: number) => { const c = 1.4; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

/** One canvas for all rooms. It only draws while something moves and it is on screen, to spare the battery. */
export default function RoomsCanvas(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const wake = useRef(() => {});
  const { cols, cell = 4.5, stairs, assemble, labelHeight = 0 } = props;
  const levels = props.levels.join();

  useEffect(() => {
    const host = box.current!;
    let renderer: WebGLRenderer;
    // No WebGL on this computer: the pictures underneath stay.
    try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); } catch { return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    host.append(renderer.domElement);

    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    camera.position.set(40, 33, 40);
    camera.lookAt(0, 0, 0);
    scene.add(new HemisphereLight('#e9e6ff', '#5b4a7a', 2.1));

    const list = levels.split(',').map(Number);
    const rows = Math.ceil(list.length / cols);
    const rooms = list.map((level) => {
      const { room, parts } = buildRoom(level);
      const holder = new Group();
      holder.add(room);
      const shadow = new Mesh(new PlaneGeometry(7, 7), new ShadowMaterial({ opacity: 0.35 }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -0.4;
      shadow.receiveShadow = true;
      holder.add(shadow);
      scene.add(holder);
      const home = parts.map((p) => p.position.y);
      return { room, holder, parts, home, lift: 0, turn: 0 };
    });

    const span = (cols * cell) / 2 + 4;
    const sun = new DirectionalLight('#fff4dd', 2.6);
    sun.position.set(3, 14, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: 60 });
    scene.add(sun);

    const place = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      // A grid fills the width so rooms line up with their labels. A single room must also fit the height.
      const perPx = list.length > 1 ? (cols * cell) / w : Math.max(cell / w, (cell * 0.97) / h);
      Object.assign(camera, { left: (-w * perPx) / 2, right: (w * perPx) / 2, top: (h * perPx) / 2, bottom: (-h * perPx) / 2 });
      camera.updateProjectionMatrix();
      const rowH = (h / rows) * perPx;
      const upScale = 1 / Math.cos(Math.atan2(33, 40 * Math.SQRT2)); // height on screen to height in the world
      rooms.forEach(({ holder }, i) => {
        const c = (i % cols) - (cols - 1) / 2;
        const r = (rows - 1) / 2 - Math.floor(i / cols);
        const x = c * cell * RIGHT;
        const rise = stairs && cols > 2 ? (i - (cols - 1) / 2) * 0.16 : 0;
        const y = (r * rowH + (labelHeight * perPx) / 2 + rise) * upScale - 1;
        holder.position.set(x, y, -x);
      });
    };

    let pointerX = 0; // -1 at the left edge, 1 at the right
    const start = performance.now();
    let frame = 0;
    let visible = true;
    let ready = false;
    const step = (now: number) => {
      frame = 0;
      if (!visible) return;
      let moving = false;
      rooms.forEach((r, i) => {
        const on = live.current.active === i;
        const goal = { lift: on ? 0.32 : 0, turn: (on ? 0.16 : 0) + pointerX * (cols === 1 ? 0.28 : 0.1) };
        r.lift += (goal.lift - r.lift) * 0.16;
        r.turn += (goal.turn - r.turn) * 0.1;
        if (Math.abs(goal.lift - r.lift) + Math.abs(goal.turn - r.turn) > 0.002) moving = true;
        const enter = Math.min(1, Math.max(0, (now - start - i * 90) / 700));
        if (enter < 1) moving = true;
        r.room.position.y = r.lift + (assemble ? 0 : (ease(enter) - 1) * 1.6);
        r.room.rotation.y = r.turn;
        if (!assemble) r.holder.scale.setScalar(0.6 + 0.4 * ease(enter));
        else r.parts.forEach((p, k) => {
          const t = Math.min(1, Math.max(0, (now - start - 150 - k * 170) / 520));
          if (t < 1) moving = true;
          p.visible = t > 0;
          p.position.y = r.home[k]! + (1 - drop(t)) * 2.2;
        });
      });
      renderer.render(scene, camera);
      if (!ready) { ready = true; live.current.onReady?.(); }
      if (moving) request();
    };
    const request = () => { if (!frame && visible) frame = requestAnimationFrame(step); };
    wake.current = request;

    // Listen on the parent, because the labels lie on top of the canvas.
    const area = host.parentElement!;
    const move = (e: PointerEvent) => {
      const b = host.getBoundingClientRect();
      pointerX = Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width) * 2 - 1));
      request();
    };
    const leave = () => { pointerX = 0; request(); };
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerleave', leave);
    const size = new ResizeObserver(() => { place(); request(); });
    size.observe(host);
    const seen = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; request(); });
    seen.observe(host);
    place();
    request();

    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      wake.current = () => {};
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerleave', leave);
      scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [levels, cols, cell, stairs, assemble, labelHeight]);

  useEffect(() => { wake.current(); }, [props.active]);
  return <div ref={box} aria-hidden="true" className="absolute inset-0" />;
}
