import type { Lead } from '../../../shared/types';

/** Matches a name, area or requirement, or any three digits of the phone number. */
export function matchesLead(l: Lead, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/\D/g, '');
  return `${l.name} ${l.city ?? ''} ${l.requirement ?? ''}`.toLowerCase().includes(q)
    || (digits.length > 2 && l.phone.replace(/\D/g, '').includes(digits));
}
