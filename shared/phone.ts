import { COUNTRY_CODE } from './config';

/** Last 10 digits: the same person whether saved as 98…, 098… or +91 98…. */
export function phoneKey(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

export function isValidPhone(raw: string): boolean {
  const n = raw.replace(/\D/g, '').length;
  return n >= 10 && n <= 15;
}

export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const local = digits.length === 10 || (digits.length === 12 && digits.startsWith(COUNTRY_CODE)) ||
    (digits.length === 11 && digits.startsWith('0'));
  if (!local) return `+${digits}`;
  const k = digits.slice(-10);
  return `+${COUNTRY_CODE} ${k.slice(0, 5)} ${k.slice(5)}`;
}
