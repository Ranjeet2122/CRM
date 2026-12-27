import type { LeadInput } from './types';

export function parseCsv(src: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = src.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const HEADERS: Record<string, keyof LeadInput> = {
  name: 'name', 'full name': 'name', 'lead name': 'name', 'customer name': 'name', 'client name': 'name',
  phone: 'phone', mobile: 'phone', 'phone number': 'phone', 'mobile number': 'phone', 'mobile no': 'phone', number: 'phone', contact: 'phone',
  email: 'email', 'email address': 'email', city: 'city', area: 'city', location: 'city',
  source: 'source', requirement: 'requirement', notes: 'requirement', remark: 'requirement', value: 'value', budget: 'value',
};

export function csvToLeads(src: string): LeadInput[] {
  const [head, ...body] = parseCsv(src);
  const cols = (head ?? []).map((h) => HEADERS[h.trim().toLowerCase().replace(/[_.]+/g, ' ').trim()]);
  if (!cols.includes('name') || !cols.includes('phone')) throw new Error('The first row needs a "Name" column and a "Phone" column');
  return body.map((r) => {
    const lead: Record<string, unknown> = { name: '', phone: '' };
    cols.forEach((key, i) => {
      const v = r[i]?.trim();
      if (!key || !v) return;
      // Facebook exports phones as "p:+91…"; Excel turns long numbers into 9.8E+09.
      if (key === 'phone') lead.phone = /^\d(\.\d+)?E\+\d+$/i.test(v) ? '' : v.replace(/^p:/, '');
      else if (key === 'value') lead.value = Number(v.replace(/[^\d.]/g, '')) || null;
      else lead[key] = v;
    });
    return lead as unknown as LeadInput;
  });
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((v) => {
    let s = String(v);
    // Stops a spreadsheet from running a cell as a formula.
    if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
}
