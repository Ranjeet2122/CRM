import { describe, expect, it } from 'vitest';
import { CircuitOpenError, createBreaker } from './breaker';
import { withCallCache } from './cachedRepo';
import { MemoryRepo } from './repo';
import { createService, type Ports } from './service';
import type { Call } from './types';

const call = (o: Partial<Call> = {}): Call => ({
  id: 'c1', leadId: 'l1', leadName: 'Meera', phone: '9876543210', ownerId: 'u1', direction: 'OUTGOING', status: 'CONNECTED',
  startedAt: '2026-12-20T05:00:00.000Z', day: '2026-12-20', durationSec: 60, ...o,
});

describe('circuit breaker', () => {
  it('opens after repeated outages, then lets one trial through', async () => {
    let now = 0;
    let hits = 0;
    const guard = createBreaker({ failures: 2, coolDownMs: 100, now: () => now });
    const bad = () => guard(async () => { hits++; throw new Error('down'); });
    await expect(bad()).rejects.toThrow('down');
    await expect(bad()).rejects.toThrow('down');
    await expect(bad()).rejects.toBeInstanceOf(CircuitOpenError);
    expect(hits).toBe(2);
    now = 101;
    let release = () => {};
    const trial = guard(() => new Promise<string>((r) => { release = () => r('ok'); }));
    await expect(guard(async () => 'second')).rejects.toBeInstanceOf(CircuitOpenError);
    release();
    await expect(trial).resolves.toBe('ok');
    await expect(guard(async () => 'fine')).resolves.toBe('fine');
  });
  it('ignores errors that are not outages', async () => {
    const guard = createBreaker({ failures: 1 });
    const no = () => guard(async () => { throw new Error('not allowed'); }, () => false);
    await expect(no()).rejects.toThrow('not allowed');
    await expect(no()).rejects.toThrow('not allowed');
  });
});

describe('call cache', () => {
  const setup = async () => {
    const db = new MemoryRepo();
    let reads = 0;
    const inner = db.queryPage.bind(db);
    db.queryPage = async (...a: Parameters<typeof inner>) => { reads++; return inner(...a); };
    await db.put('Call', call());
    const server = () => withCallCache(db, () => '2026-12-27', () => 0);
    return { db, server, reads: () => reads };
  };
  const page = { limit: 10 };

  it('reads a finished day once, and never caches today', async () => {
    const { server, reads } = await setup();
    const s = server();
    await s.queryPage('callsByDay', '2026-12-20', page);
    await s.queryPage('callsByDay', '2026-12-20', page);
    expect(reads()).toBe(1);
    await s.queryPage('callsByDay', '2026-12-27', page);
    await s.queryPage('callsByDay', '2026-12-27', page);
    expect(reads()).toBe(3);
  });
  it('shows an edit made through another server copy', async () => {
    const { server } = await setup();
    const [a, b] = [server(), server()];
    await a.queryPage('callsByDay', '2026-12-20', page);
    await b.update('Call', 'c1', { note: 'edited' });
    expect((await a.queryPage('callsByDay', '2026-12-20', page)).items[0]!.note).toBe('edited');
  });
});

describe('import jobs', () => {
  it('a job that stopped half way finishes without adding anyone twice', async () => {
    const db = new MemoryRepo();
    let n = 0;
    const queue: string[] = [];
    const ports: Ports = {
      repo: db, now: () => new Date('2026-12-27T06:00:00Z'), newId: () => `id${++n}`, newToken: () => 't', hash: async (t) => t,
      users: { find: async () => ({ email: 'boss@x.in' }), create: async () => ({ id: 'u1' }), setActive: async () => {} },
      files: { putUrl: async () => '', getUrl: async () => '', exists: async () => true },
      enqueue: async (id) => { queue.push(id); },
    };
    const svc = createService(ports);
    const boss = { id: 'boss', isBootstrapAdmin: true };
    await svc.run('createEmployee', { name: 'Asha', email: 'a@x.in', role: 'EXECUTIVE' }, boss);
    const rows = [1, 2, 3].map((i) => ({ name: `L${i}`, phone: `900000000${i}` }));
    const job = await svc.run('queueImport', { rows, ownerIds: ['u1'] }, boss);
    expect(await svc.run('importStatus', { id: job.id }, boss)).toMatchObject({ status: 'WAITING' });

    const real = db.putMany.bind(db);
    db.putMany = async () => { throw new Error('network'); };
    await expect(svc.runJob(queue[0]!)).rejects.toThrow('network');
    db.putMany = real;
    await svc.runJob(queue[0]!);
    expect(await svc.run('importStatus', { id: job.id }, boss)).toMatchObject({ status: 'DONE', result: { created: 3, duplicates: 0 } });
    const { items } = await svc.run('listLeads', {}, boss);
    expect(items).toHaveLength(3);
    // The history line lost in the first try is written by the second.
    expect((await svc.run('getLead', { id: items[0]!.id }, boss)).activities).toHaveLength(1);
  });
});
