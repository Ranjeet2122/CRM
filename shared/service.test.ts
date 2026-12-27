import { beforeEach, describe, expect, it } from 'vitest';
import { phoneKey } from './phone';
import { MemoryRepo } from './repo';
import { createService, type Caller, type Service } from './service';
import { callBuckets, callStats, statsByEmployee } from './stats';
import { dayEnd, dayOf, dayStart } from './time';
import type { Call, OpName, Ops } from './types';

const NOW = new Date('2026-12-27T06:00:00Z');
let svc: Service;
let repo: MemoryRepo;
let uploaded: Set<string>;
let clock: Date;
const boss: Caller = { id: 'boss', isBootstrapAdmin: true };
const asha: Caller = { id: 'u1', isBootstrapAdmin: false };
const ravi: Caller = { id: 'u2', isBootstrapAdmin: false };
const run = <K extends OpName>(op: K, input: Ops[K]['in'], who: Caller) => svc.run(op, input, who);

beforeEach(async () => {
  repo = new MemoryRepo();
  uploaded = new Set();
  clock = NOW;
  let n = 0;
  let u = 0;
  svc = createService({
    repo, now: () => clock, newId: () => `id${++n}`, newToken: () => `token${++n}`, hash: async (t) => `h:${t}`,
    users: { find: async () => ({ email: 'boss@x.in' }), create: async () => ({ id: `u${++u}` }), setActive: async () => {} },
    files: {
      putUrl: async (k) => `put:${k}`, getUrl: async (k) => `get:${k}`, exists: async (k) => uploaded.has(k),
    },
  });
  await run('createEmployee', { name: 'Asha', email: 'asha@x.in', role: 'EXECUTIVE' }, boss);
  await run('createEmployee', { name: 'Ravi', email: 'ravi@x.in', role: 'EXECUTIVE' }, boss);
});

const lead = (who = asha, phone = '98765 43210', name = 'Meera') => run('saveLead', { name, phone }, who);
const sync = (token: string, calls: any[] = [], locations: any[] = []) =>
  svc.device(token, { action: 'sync', calls, locations }) as Promise<any>;
const deviceCall = (o = {}) => ({
  phoneKey: '9876543210', direction: 'OUTGOING', status: 'CONNECTED', startedAt: NOW.getTime() - 60_000, durationSec: 95, ...o,
});
const phoneFor = async (who: Caller) => (await run('registerDevice', { model: 'Redmi', consentVersion: 'v1' }, who)).token;

describe('access', () => {
  it('turns away people an admin has not added', async () => {
    await expect(run('me', undefined, { id: 'x', isBootstrapAdmin: false })).rejects.toThrow('not set up');
  });
  it('hides other executives\' leads and calls', async () => {
    const l = await lead();
    const t = await phoneFor(asha);
    const { calls: [c] } = await sync(t, [deviceCall()]);
    await expect(run('getLead', { id: l.id }, ravi)).rejects.toThrow('not found');
    await expect(run('logOutcome', { leadId: l.id, note: 'hi' }, ravi)).rejects.toThrow('not found');
    await expect(run('saveLead', { id: l.id, name: 'X', phone: '9876543210' }, ravi)).rejects.toThrow();
    await expect(run('audioUrl', { callId: c.callId, kind: 'recording' }, ravi)).rejects.toThrow('not found');
    await expect(run('locations', { employeeId: 'u1', day: '2026-12-27' }, ravi)).rejects.toThrow('not found');
    expect((await run('listLeads', {}, ravi)).items).toEqual([]);
    expect(await run('listCalls', { from: '2026-12-27', to: '2026-12-27' }, ravi)).toEqual([]);
    expect(await run('listCalls', { from: '2026-12-27', to: '2026-12-27' }, boss)).toHaveLength(1);
  });
  it('keeps admin actions from executives', async () => {
    const l = await lead();
    await expect(run('createEmployee', { name: 'Z', email: 'z@z.in', role: 'ADMIN' }, asha)).rejects.toThrow('admins');
    await expect(run('updateEmployee', { id: 'u1', role: 'ADMIN' }, asha)).rejects.toThrow('admins');
    await expect(run('deleteLead', { id: l.id }, asha)).rejects.toThrow('admins');
    await expect(run('importLeads', { rows: [], ownerIds: ['u1'] }, asha)).rejects.toThrow('managers');
    await expect(run('saveLead', { id: l.id, name: 'M', phone: '9876543210', ownerId: 'u2' }, asha)).rejects.toThrow('managers');
    expect(await run('listEmployees', undefined, asha)).toHaveLength(1);
  });
  it('rejects names that are not operations', async () => {
    await expect(svc.run('constructor' as OpName, undefined as never, boss)).rejects.toThrow('Unknown operation');
  });
  it('deactivating someone signs out their phone; admins cannot lock themselves out', async () => {
    const t = await phoneFor(asha);
    await run('updateEmployee', { id: 'u1', active: false }, boss);
    await expect(sync(t)).rejects.toThrow('signed out');
    await expect(run('me', undefined, asha)).rejects.toThrow('turned off');
    await expect(run('updateEmployee', { id: 'boss', active: false }, boss)).rejects.toThrow('own admin');
  });
});

describe('leads', () => {
  it('treats one number written differently as the same person', async () => {
    expect(new Set(['+91 98765-43210', '098765 43210', '9876543210'].map(phoneKey)).size).toBe(1);
    await lead();
    await expect(lead(asha, '+91 98765 43210', 'Copy')).rejects.toThrow('Meera already has');
    await expect(lead(ravi, '+91 98765 43210', 'Copy')).rejects.toThrow('belongs to another lead');
  });
  it('imports in turn, skipping duplicates and bad rows', async () => {
    await lead();
    const r = await run('importLeads', {
      ownerIds: ['u1', 'u2'],
      rows: [{ name: 'A', phone: '9000000001' }, { name: 'B', phone: '9000000002' }, { name: 'B2', phone: '+919000000002' },
        { name: 'Old', phone: '9876543210' }, { name: '', phone: '9000000003' }, { name: 'C', phone: '12' }],
    }, boss);
    expect(r).toEqual({ created: 2, duplicates: 2, invalid: 2 });
    expect((await run('listLeads', {}, ravi)).items).toHaveLength(1);
  });
  it('records outcome, stage and follow-up together, and can clear the follow-up', async () => {
    const l = await lead();
    const r = await run('logOutcome', {
      leadId: l.id, disposition: 'VISIT_BOOKED', note: 'Saturday', stage: 'SITE_VISIT', nextFollowUpAt: '2026-12-28T05:00:00Z',
    }, asha);
    expect(r.lead).toMatchObject({ stage: 'SITE_VISIT', nextFollowUpAt: '2026-12-28T05:00:00.000Z' });
    expect((await run('getLead', { id: l.id }, asha)).activities).toHaveLength(3);
    expect((await run('logOutcome', { leadId: l.id, note: 'x' }, asha)).lead.nextFollowUpAt).toBeTruthy();
    expect((await run('logOutcome', { leadId: l.id, nextFollowUpAt: null }, asha)).lead.nextFollowUpAt).toBeNull();
  });
});

describe('phone sync', () => {
  it('stores CRM calls once and ignores personal numbers', async () => {
    const l = await lead();
    const t = await phoneFor(asha);
    const calls = [deviceCall(), deviceCall({ phoneKey: '9111111111' })];
    const first = await sync(t, calls);
    await sync(t, calls);
    expect(first.calls.map((c: any) => !!c.callId).sort()).toEqual([false, true]);
    const { calls: stored, lead: after } = await run('getLead', { id: l.id }, asha);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ durationSec: 95, status: 'CONNECTED', day: '2026-12-27' });
    expect(after.stage).toBe('CONTACTED');
  });
  it('re-sending a call keeps the outcome the executive wrote', async () => {
    const l = await lead();
    const t = await phoneFor(asha);
    const { calls: [c] } = await sync(t, [deviceCall()]);
    await run('logOutcome', { leadId: l.id, callId: c.callId, disposition: 'INTERESTED' }, asha);
    await sync(t, [deviceCall()]);
    expect((await run('getLead', { id: l.id }, asha)).calls[0]!.disposition).toBe('INTERESTED');
  });
  it('unanswered calls have no talk time and do not move the stage', async () => {
    const l = await lead();
    await sync(await phoneFor(asha), [deviceCall({ status: 'NOT_ANSWERED', durationSec: 30 })]);
    const r = await run('getLead', { id: l.id }, asha);
    expect(r.calls[0]!.durationSec).toBe(0);
    expect(r.lead.stage).toBe('NEW');
  });
  it('keeps location only while on duty', async () => {
    const t = await phoneFor(asha);
    const at = NOW.getTime();
    const pt = (d: number) => ({ at: at + d, lat: 18.5, lng: 73.8 });
    await sync(t, [], [pt(0)]);
    await run('setDuty', { on: true }, asha);
    clock = new Date(at + 100_000);
    await sync(t, [], [pt(-5000), pt(50_000)]);
    await run('setDuty', { on: false }, asha);
    clock = new Date(at + 300_000);
    await sync(t, [], [pt(90_000), pt(200_000)]);
    const pts = await run('locations', { employeeId: 'u1', day: '2026-12-27' }, boss);
    expect(pts.map((p) => Date.parse(p.at) - at)).toEqual([50_000, 90_000]);
  });
  it('needs consent first, and one phone replaces another', async () => {
    await expect(run('setDuty', { on: true }, asha)).rejects.toThrow('Accept tracking');
    await expect(run('registerDevice', { model: 'x', consentVersion: '' }, asha)).rejects.toThrow('Consent');
    const old = await phoneFor(asha);
    const cur = await phoneFor(asha);
    await expect(sync(old)).rejects.toThrow('signed out');
    await expect(sync(cur)).resolves.toBeTruthy();
  });
  it('attaches audio only to your own call, only after it uploads', async () => {
    await lead();
    const t = await phoneFor(asha);
    const { calls: [c] } = await sync(t, [deviceCall()]);
    const body = { callId: c.callId, kind: 'recording', ext: 'm4a' } as const;
    await expect(svc.device(await phoneFor(ravi), { action: 'uploadUrl', size: 5, ...body })).rejects.toThrow('not found');
    await expect(svc.device(t, { action: 'uploadUrl', size: 5, ...body, ext: 'exe' })).rejects.toThrow('not supported');
    const { url } = await svc.device(t, { action: 'uploadUrl', size: 5, ...body }) as any;
    await expect(svc.device(t, { action: 'uploaded', ...body })).rejects.toThrow('did not finish');
    uploaded.add(url.slice(4));
    await svc.device(t, { action: 'uploaded', ...body });
    expect((await run('audioUrl', { callId: c.callId, kind: 'recording' }, boss)).url).toContain('recordings/u1/');
  });
});

describe('time and stats', () => {
  it('uses the Indian calendar day', () => {
    expect(dayOf('2026-12-26T18:30:00Z')).toBe('2026-12-27');
    expect(dayStart('2026-12-27')).toBe('2026-12-26T18:30:00.000Z');
    expect(dayOf(dayEnd('2026-12-27'))).toBe('2026-12-27');
  });
  it('counts reached leads and average over connected calls only', () => {
    const c = (o: Partial<Call>): Call => ({
      id: 'a', leadId: 'l1', leadName: '', phone: '', ownerId: 'u1', direction: 'OUTGOING', status: 'CONNECTED',
      startedAt: '2026-12-27T05:00:00Z', day: '2026-12-27', durationSec: 60, ...o,
    });
    const calls = [c({}), c({ durationSec: 120 }), c({ leadId: 'l2', status: 'NOT_ANSWERED', durationSec: 0 })];
    expect(callStats(calls)).toMatchObject({ calls: 3, connected: 2, leadsReached: 1, avgTalkSec: 90 });
    expect(callStats([]).connectRate).toBe(0);
    expect(callBuckets(calls, '2026-12-27', '2026-12-27').reduce((s, b) => s + b.connected + b.other, 0)).toBe(3);
    expect(callBuckets(calls, '2026-12-25', '2026-12-27').map((b) => b.connected)).toEqual([0, 0, 2]);
    expect(statsByEmployee(calls, [])).toEqual([]);
  });
});
