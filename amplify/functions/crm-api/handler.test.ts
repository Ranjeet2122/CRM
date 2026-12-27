/** The real server code against a real (local) DynamoDB, the way AWS runs it. Only Cognito is a stand-in. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gunzipSync } from 'node:zlib';
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import dynalite from 'dynalite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { INDEXES } from '../../../shared/repo';

const listen = (s: Server) => new Promise<string>((done) => {
  s.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${(s.address() as AddressInfo).port}`));
});
const TABLES = ['Employee', 'Lead', 'Call', 'Activity', 'LocationPoint', 'Device', 'System'];
let db: Server;
let cognito: Server;
let dbCalls: string[] = [];
let cognitoDown = false;
let handler: (e: any) => Promise<any>;
let lines: Record<string, any>[] = [];

beforeAll(async () => {
  db = dynalite({ createTableMs: 0 }) as Server;
  db.on('request', (req) => dbCalls.push(String(req.headers['x-amz-target']).split('.')[1]!));
  let people = 0;
  cognito = createServer((req, res) => {
    const op = String(req.headers['x-amz-target']).split('.')[1];
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      res.setHeader('content-type', 'application/x-amz-json-1.1');
      if (cognitoDown) { res.statusCode = 500; res.end('{"__type":"InternalErrorException"}'); return; }
      const email = JSON.parse(body).Username;
      res.end(JSON.stringify(op === 'AdminGetUser'
        ? { Username: 'boss', UserAttributes: [{ Name: 'email', Value: 'boss@x.in' }] }
        : { User: { Attributes: [{ Name: 'sub', Value: `person-${++people}` }, { Name: 'email', Value: email }] } }));
    });
  });
  const [dbUrl, cognitoUrl] = await Promise.all([listen(db), listen(cognito)]);
  Object.assign(process.env, {
    AWS_REGION: 'ap-south-1', AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test', AUDIO_BUCKET: 'audio', USER_POOL_ID: 'ap-south-1_test',
    AWS_ENDPOINT_URL_DYNAMODB: dbUrl, AWS_ENDPOINT_URL_COGNITO_IDENTITY_PROVIDER: cognitoUrl,
    ...Object.fromEntries(TABLES.map((t) => [`TABLE_${t.toUpperCase()}`, `${t}-test`])),
  });
  const admin = new DynamoDBClient({ endpoint: dbUrl });
  for (const table of TABLES) {
    const indexes = Object.entries(INDEXES).filter(([, ix]) => ix.table === table);
    const keys = new Set(['id', ...indexes.flatMap(([, ix]) => [ix.pk, ...(ix.sk ? [ix.sk] : [])])]);
    await admin.send(new CreateTableCommand({
      TableName: `${table}-test`, BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [...keys].map((k) => ({ AttributeName: k, AttributeType: 'S' })),
      KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
      GlobalSecondaryIndexes: indexes.length ? indexes.map(([IndexName, ix]) => ({
        IndexName, Projection: { ProjectionType: 'ALL' },
        KeySchema: [{ AttributeName: ix.pk, KeyType: 'HASH' }, ...(ix.sk ? [{ AttributeName: ix.sk, KeyType: 'RANGE' } as const] : [])],
      })) : undefined,
    }));
  }
  vi.spyOn(process.stdout, 'write').mockImplementation(((s: string) => {
    for (const l of String(s).split('\n')) if (l.startsWith('{')) lines.push(JSON.parse(l));
    return true;
  }) as never);
  ({ handler } = await import('./handler') as any);
}, 30_000);
afterAll(() => { vi.restoreAllMocks(); db.close(); cognito.close(); });

const rpc = async (op: string, input?: unknown, sub = 'boss', key?: string) => JSON.parse(await handler({
  arguments: { op, input: JSON.stringify(input ?? null), key },
  identity: { sub, claims: { 'cognito:groups': sub === 'boss' ? ['ADMIN'] : [] } },
}));
const phone = (token: string, body: unknown, headers = {}) => handler({
  requestContext: { http: { method: 'POST' } }, headers: { authorization: `Bearer ${token}`, ...headers }, body: JSON.stringify(body),
});
const ok = async (...a: Parameters<typeof rpc>) => { const r = await rpc(...a); expect(r).toMatchObject({ ok: true }); return r.data; };

describe('the deployed server code', () => {
  let asha: string;
  let ravi: string;
  let token: string;

  it('signs in the first admin and adds people', async () => {
    expect(await ok('me')).toMatchObject({ role: 'ADMIN', email: 'boss@x.in' });
    asha = (await ok('createEmployee', { name: 'Asha', email: 'asha@x.in', role: 'EXECUTIVE' })).id;
    ravi = (await ok('createEmployee', { name: 'Ravi', email: 'ravi@x.in', role: 'EXECUTIVE' })).id;
    expect(await ok('listEmployees')).toHaveLength(3);
    token = (await ok('registerDevice', { model: 'Redmi', consentVersion: 'v1' }, asha)).token;
  });

  it('keeps executives apart', async () => {
    const lead = await ok('saveLead', { name: 'Meera', phone: '9876543210' }, asha);
    expect(await rpc('getLead', { id: lead.id }, ravi)).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect((await ok('listLeads', {}, ravi)).items).toEqual([]);
    expect(await rpc('deleteLead', { id: lead.id }, asha)).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('treats database syntax in the input as plain text', async () => {
    const name = "x'; DROP TABLE Lead; -- #pk = :pk";
    const lead = await ok('saveLead', { name, phone: '9000000099' }, asha);
    expect((await ok('getLead', { id: lead.id }, asha)).lead.name).toBe(name);
    for (const id of ["' OR 1=1", { $ne: null }, '*', { S: lead.id }]) {
      expect(await rpc('getLead', { id }, asha)).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    }
    expect((await ok('listLeads', {}, ravi)).items).toEqual([]);
  });

  it('syncs 60 calls without one lookup per call', async () => {
    const startedAt = Date.now() - 3_600_000;
    const calls = Array.from({ length: 60 }, (_, i) => ({
      phoneKey: '9876543210', direction: 'OUTGOING', status: 'CONNECTED', startedAt: startedAt + i * 1000, durationSec: 30,
    }));
    dbCalls = [];
    const r = await phone(token, { action: 'sync', calls, locations: [] }, { 'accept-encoding': 'gzip' });
    expect(r.headers['content-encoding']).toBe('gzip');
    const body = JSON.parse(gunzipSync(Buffer.from(r.body, 'base64')).toString());
    expect(body.calls.filter((c: any) => c.callId)).toHaveLength(60);
    expect(dbCalls.filter((c) => /^(Query|GetItem|BatchGetItem|Scan)$/.test(c)).length).toBeLessThan(6);
    dbCalls = [];
    await phone(token, { action: 'sync', calls, locations: [] });
    expect(dbCalls.filter((c) => c === 'PutItem')).toHaveLength(0); // sent again: nothing is stored twice
  });

  it('pages through calls, and a changed cursor cannot reach another person', async () => {
    const day = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const from = new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);
    const mine = await ok('listCallsPage', { from, to: day }, asha);
    expect(mine).toMatchObject({ cursor: null });
    expect(mine.items).toHaveLength(60);
    expect((await ok('listCallsPage', { from, to: day })).items).toHaveLength(60);
    const forged = Buffer.from(JSON.stringify([mine.items[0].id, mine.items[0].startedAt])).toString('base64url');
    expect((await ok('listCallsPage', { from, to: day, cursor: forged }, ravi)).items).toEqual([]);
    expect(await rpc('listCallsPage', { from, to: day, cursor: 'rubbish' }, ravi)).toMatchObject({ ok: false, code: 'INVALID' });
  });

  it('does a repeated save once', async () => {
    const input = { name: 'Once', phone: '9000000055' };
    const first = await ok('saveLead', input, asha, 'retry-key-1');
    expect(await ok('saveLead', input, asha, 'retry-key-1')).toEqual(first);
    const both = await Promise.all([1, 2].map(() => rpc('logOutcome', { leadId: first.id, note: 'Hi' }, asha, 'retry-key-2')));
    expect(both.some((r) => r.ok)).toBe(true);
    const { activities } = await ok('getLead', { id: first.id }, asha);
    expect(activities.filter((a: any) => a.type === 'NOTE')).toHaveLength(1);
  });

  it('runs an import as a job', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ name: `Row ${i}`, phone: String(9100000000 + i) }));
    const job = await ok('queueImport', { rows, ownerIds: [asha, ravi] });
    expect(await ok('importStatus', { id: job.id })).toMatchObject({ status: 'DONE', result: { created: 40, duplicates: 0, invalid: 0 } });
    // The queue may deliver a message twice.
    expect(await handler({ Records: [{ messageId: 'm', body: JSON.stringify({ jobId: job.id }) }] })).toEqual({ batchItemFailures: [] });
    expect((await ok('listLeads', {}, ravi)).items).toHaveLength(20);
    expect(await rpc('importStatus', { id: job.id }, asha)).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('slows down someone who asks too often', async () => {
    const day = '2026-12-01';
    const codes = new Set<string>();
    for (let i = 0; i < 4; i++) {
      for (const r of await Promise.all(Array.from({ length: 80 }, () => rpc('locations', { employeeId: ravi, day }, ravi)))) codes.add(r.code ?? 'OK');
    }
    expect([...codes].sort()).toEqual(['OK', 'RATE_LIMITED']);
    expect((await phone('x', { action: 'contacts' })).statusCode).toBe(401);
  }, 30_000);

  it('logs one JSON line per request with traces, and no personal details', async () => {
    lines = [];
    await ok('saveLead', { name: 'Secret Person', phone: '9222222222' }, asha);
    const summary = lines.find((l) => l.msg === 'request');
    expect(summary).toMatchObject({ level: 'info', kind: 'rpc', op: 'saveLead', code: 'OK', failed: false });
    const root = lines.find((l) => l.span === 'rpc saveLead')!;
    const child = lines.find((l) => String(l.span).startsWith('db '))!;
    expect(child).toMatchObject({ traceId: root.traceId, requestId: root.requestId });
    expect(child.parentSpanId).toBeTruthy();
    expect(JSON.stringify(lines)).not.toMatch(/Secret Person|9222222222/);
  });

  it('hides our own failures, and stops calling a service that is down', async () => {
    cognitoDown = true;
    const tries = [];
    for (let i = 0; i < 7; i++) tries.push(await rpc('createEmployee', { name: 'N', email: `n${i}@x.in`, role: 'EXECUTIVE' }));
    expect(tries[0]).toEqual({ ok: false, code: 'INTERNAL', error: 'Something went wrong. Please try again.' });
    expect(tries.at(-1)).toMatchObject({ ok: false, code: 'UNAVAILABLE' });
    expect(await rpc('me')).toMatchObject({ ok: true }); // the rest of the CRM keeps working
  }, 30_000);
});
