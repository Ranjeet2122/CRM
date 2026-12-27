/** Demo mode: the real CRM rules running in the browser on made-up data. Nothing leaves this page. */
import { MemoryRepo } from '../../shared/repo';
import { createService } from '../../shared/service';
import { addDays, dayOf, dayStart } from '../../shared/time';
import { DISPOSITIONS, STAGES, type Call, type Employee, type Lead, type Stage } from '../../shared/types';
import { DEMO_EMAIL, DEMO_PASSWORD, type Backend } from './client';

// Fixed seed, so the sample data looks the same on every load.
let seed = 42;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;

async function seedData(repo: MemoryRepo) {
  const now = Date.now();
  const today = dayOf(now);
  const person = (id: string, name: string, role: Employee['role'], o: Partial<Employee> = {}): Employee => ({
    id, name, email: `${name.split(' ')[0]!.toLowerCase()}@example.com`, role, active: true, onDuty: false, ...o,
  });
  const field = (id: string, name: string, lat: number, lng: number, onDuty: boolean, mins: number, battery: number) =>
    person(id, name, 'EXECUTIVE', {
      onDuty, dutyStartedAt: new Date(now - 4 * 3_600_000).toISOString(), consentAt: dayStart(addDays(today, -30)),
      consentVersion: 'demo', deviceModel: pick(['Redmi Note 13', 'Samsung M34', 'Vivo T3', 'Realme 12']), battery,
      lastSyncAt: new Date(now - mins * 60_000).toISOString(), lastLat: lat, lastLng: lng,
      lastLocationAt: new Date(now - mins * 60_000).toISOString(),
    });
  const execs = [
    field('demo-asha', 'Asha Kulkarni', 18.5679, 73.9143, true, 3, 82),
    field('demo-ravi', 'Ravi Deshmukh', 18.5204, 73.8567, true, 8, 54),
    field('demo-neha', 'Neha Shaikh', 18.5913, 73.7389, true, 6, 31),
    field('demo-omkar', 'Omkar Jadhav', 18.4575, 73.8508, false, 140, 67),
  ];
  for (const e of [person('demo-admin', 'Demo Admin', 'ADMIN', { email: DEMO_EMAIL.ADMIN }), person('demo-manager', 'Demo Manager', 'MANAGER', { email: DEMO_EMAIL.MANAGER }), ...execs]) {
    await repo.put('Employee', e);
  }

  const first = ['Meera', 'Sanjay', 'Farah', 'Vikram', 'Anita', 'Joseph', 'Pooja', 'Imran', 'Kavita', 'Rohit', 'Sunita', 'Arjun'];
  const last = ['Patil', 'Rao', 'Khan', 'Joshi', 'Fernandes', 'Mehta', 'Pawar', 'Iyer', 'Gupta', 'More'];
  const leads: Lead[] = [];
  for (let i = 0; i < 84; i++) {
    const stage: Stage = i % 9 === 0 ? 'NEW' : pick(STAGES);
    const open = stage !== 'WON' && stage !== 'LOST';
    const created = dayStart(addDays(today, -Math.floor(rand() * 40)));
    const phone = `90000${String(10000 + i)}`;
    const lead: Lead = {
      id: `lead-${i}`, name: `${first[i % 12]} ${last[(i * 7 + Math.floor(i / 12)) % 10]}`, phone, phoneKey: phone,
      city: pick(['Kharadi', 'Baner', 'Wakad', 'Hadapsar', 'Kothrud', 'Hinjewadi']),
      source: pick(['Instagram', 'Website', 'Referral', 'Walk-in', 'Facebook ad']),
      requirement: pick(['2 BHK full interior', 'Modular kitchen', '3 BHK full interior', 'Wardrobe and TV unit', 'Office interior']),
      value: Math.round(2 + rand() * 16) * 50_000, stage, ownerId: execs[i % 4]!.id, createdAt: created, updatedAt: created,
      nextFollowUpAt: open && rand() > 0.45
        ? new Date(Date.parse(dayStart(addDays(today, Math.floor(rand() * 6) - 1))) + (10 + Math.floor(rand() * 8)) * 3_600_000).toISOString()
        : null,
    };
    leads.push(lead);
  }
  const pace: Record<string, number> = { 'demo-asha': 17, 'demo-ravi': 13, 'demo-neha': 15, 'demo-omkar': 8 };
  for (let d = 29; d >= 0; d--) {
    const day = addDays(today, -d);
    if (new Date(day).getUTCDay() === 0 && d !== 0) continue;
    for (const e of execs) {
      const mine = leads.filter((l) => l.ownerId === e.id && l.stage !== 'NEW');
      for (let n = Math.round(pace[e.id]! * (0.7 + rand() * 0.6)); n > 0; n--) {
        let at = Date.parse(dayStart(day)) + (9.5 + rand() * 9.5) * 3_600_000;
        if (at > now) continue; // later today hasn't happened yet
        const lead = pick(mine);
        const incoming = rand() < 0.18;
        const connected = rand() < (e.id === 'demo-omkar' ? 0.45 : 0.64);
        const startedAt = new Date(at).toISOString();
        const id = `${e.id}_${Math.floor(at)}`;
        const call: Call = {
          id, leadId: lead.id, leadName: lead.name, phone: lead.phone, ownerId: e.id, day: dayOf(at), startedAt,
          direction: incoming ? 'INCOMING' : 'OUTGOING',
          status: connected ? 'CONNECTED' : incoming ? 'MISSED' : 'NOT_ANSWERED',
          durationSec: connected ? Math.round(25 + rand() ** 2 * 540) : 0,
          recordingKey: connected && rand() > 0.12 ? `recordings/${id}.m4a` : null,
          disposition: connected ? (rand() > 0.25 ? pick(DISPOSITIONS.filter((x) => x !== 'NO_ANSWER')) : null) : 'NO_ANSWER',
          note: connected && rand() > 0.7 ? pick(['Wants a quote by Friday', 'Asked for kitchen photos', 'Will discuss with family', 'Possession in March']) : null,
        };
        await repo.put('Call', call);
        if (!lead.lastContactedAt || lead.lastContactedAt < startedAt) lead.lastContactedAt = lead.updatedAt = startedAt;
      }
    }
  }
  for (const l of leads) {
    await repo.put('Lead', l);
    await repo.put('Activity', { id: `act-${l.id}`, leadId: l.id, actorId: 'demo-manager', actorName: 'Demo Manager', type: 'CREATED', text: 'Lead added', at: l.createdAt });
  }
  for (const e of execs) {
    let lat = e.lastLat! - 0.03;
    let lng = e.lastLng! - 0.02;
    for (let i = 0; i < 20; i++) {
      const at = Date.parse(e.lastLocationAt!) - (19 - i) * 600_000;
      lat += 0.0015 + (rand() - 0.5) * 0.004;
      lng += 0.001 + (rand() - 0.5) * 0.004;
      const end = i === 19;
      await repo.put('LocationPoint', {
        id: `${e.id}_${at}`, employeeId: e.id, at: new Date(at).toISOString(), lat: end ? e.lastLat! : lat, lng: end ? e.lastLng! : lng, expiresAt: 0,
      });
    }
  }
}

/** A short soft tone, standing in for a recording. */
function sampleAudio(): string {
  const rate = 8000;
  const n = rate * 3;
  const buf = new DataView(new ArrayBuffer(44 + n));
  const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); buf.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true); buf.setUint16(22, 1, true); buf.setUint32(24, rate, true); buf.setUint32(28, rate, true);
  buf.setUint16(32, 1, true); buf.setUint16(34, 8, true); str(36, 'data'); buf.setUint32(40, n, true);
  for (let i = 0; i < n; i++) buf.setUint8(44 + i, 128 + 18 * Math.sin((i / rate) * 2 * Math.PI * 330) * (1 - i / n));
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

export async function createDemoBackend(): Promise<Backend> {
  const repo = new MemoryRepo();
  await seedData(repo);
  // Stands in for Cognito: people added in the demo get the same password, and must choose their own at first sign-in.
  const accounts = new Map((await repo.scan('Employee')).items.map((e: Employee) => [e.email, { id: e.id, password: DEMO_PASSWORD, isNew: false }]));
  const service = createService({
    repo, now: () => new Date(), newId: () => crypto.randomUUID(), newToken: () => crypto.randomUUID(), hash: async (t) => t,
    users: { find: async (id) => ({ email: id }), create: async ({ email }) => {
      const account = { id: crypto.randomUUID(), password: DEMO_PASSWORD, isNew: true };
      accounts.set(email, account);
      return account;
    }, setActive: async () => {} },
    files: { putUrl: async () => '', getUrl: async () => sampleAudio(), exists: async () => true },
  });
  const KEY = 'demo-user';
  const nope = async () => { throw new Error("The demo can't send emails. This works in the real CRM."); };
  let waiting = '';
  return {
    isDemo: true,
    call: (op, input, retryKey) => service.run(op, input, { id: sessionStorage.getItem(KEY) ?? '', isBootstrapAdmin: false }, retryKey),
    isSignedIn: async () => !!sessionStorage.getItem(KEY),
    async signIn(email, password) {
      const account = accounts.get(email);
      if (!account || account.password !== password) throw new Error('Wrong email or password');
      if (account.isNew) { waiting = email; return 'NEW_PASSWORD'; }
      sessionStorage.setItem(KEY, account.id);
      return 'DONE';
    },
    async setNewPassword(password) {
      const account = accounts.get(waiting)!;
      Object.assign(account, { password, isNew: false });
      sessionStorage.setItem(KEY, account.id);
    },
     requestReset: nope, confirmReset: nope,
    async signOut() { sessionStorage.removeItem(KEY); },
  };
}
