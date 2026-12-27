import { Component, lazy, Suspense, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import type { Stage } from '../../shared/types';

const RoomsCanvas = lazy(() => import('../three/RoomsCanvas'));

/** How finished the room is at each stage. A lost lead goes back to an empty shell. */
export const STAGE_LEVEL: Record<Stage, number> = { NEW: 0, CONTACTED: 1, SITE_VISIT: 2, QUOTATION: 3, NEGOTIATION: 4, WON: 5, LOST: 0 };

/** The still picture of a room: shown until the 3D is ready, and instead of it where motion is not wanted. */
export function RoomImage({ level, className = '' }: { level: number; className?: string }) {
  return <img src={`./rooms/${level}.webp`} alt="" width={360} height={400} loading="lazy" decoding="async" className={className} />;
}

/** 3D is a treat, not a need: skip it for reduced motion, data saver and after a failed load. */
function useWants3D() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const saver = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saver || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Let the page itself finish first.
    const later = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
    const id = later(() => setOk(true));
    return () => (window.cancelIdleCallback ?? clearTimeout)(id as number);
  }, []);
  return ok;
}
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() { return this.state.failed ? null : this.props.children; }
}

/** The 3D layer. Put it in a positioned box, over RoomImage pictures that hide once `onReady` fires. */
export function Rooms3D(props: ComponentProps<typeof RoomsCanvas>) {
  return useWants3D() ? <Quiet><Suspense fallback={null}><RoomsCanvas {...props} /></Suspense></Quiet> : null;
}

/** One room in a box of its own. */
export function Room({ level, className = '', assemble }: { level: number; className?: string; assemble?: boolean }) {
  const [ready, setReady] = useState(false);
  return (
    <div className={`relative ${className}`}>
      <RoomImage level={level} className={`absolute inset-0 size-full object-contain transition-opacity ${ready ? 'opacity-0' : ''}`} />
      <Rooms3D levels={[level]} cols={1} cell={5.2} assemble={assemble} onReady={() => setReady(true)} />
    </div>
  );
}
