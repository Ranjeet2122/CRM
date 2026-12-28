import type { Stage } from '../../shared/types';

/** AI-generated pictures, one for each stage. They do not show Urbanline's own work. */
const PHOTO: Record<Stage, number> = { NEW: 0, CONTACTED: 1, SITE_VISIT: 2, QUOTATION: 3, NEGOTIATION: 4, WON: 5, LOST: 0 };

export function StagePhoto({ stage, className = '' }: { stage: Stage; className?: string }) {
  return <img src={`./photos/${PHOTO[stage]}.webp`} alt="" decoding="async" className={`object-cover ${stage === 'LOST' ? 'grayscale' : ''} ${className}`} />;
}

export const Logo = ({ className = '' }: { className?: string }) => <img src="./logo.webp" alt="Urbanline Interiors" width={560} height={151} className={`h-auto ${className}`} />;
