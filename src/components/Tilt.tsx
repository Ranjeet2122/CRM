import type { ComponentProps, PointerEvent } from 'react';

/** Leans towards the mouse, like a card on a table. Touch screens are left alone. */
export function Tilt({ className = '', ...rest }: ComponentProps<'div'>) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.currentTarget;
    const b = el.getBoundingClientRect();
    el.style.setProperty('--ry', `${((e.clientX - b.left) / b.width - 0.5) * 14}deg`);
    el.style.setProperty('--rx', `${(0.5 - (e.clientY - b.top) / b.height) * 14}deg`);
  };
  const leave = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.removeProperty('--rx'); e.currentTarget.style.removeProperty('--ry'); };
  return <div className={`tilt ${className}`} onPointerMove={move} onPointerLeave={leave} {...rest} />;
}
