import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import {
  AdminCreateUserCommand, AdminDisableUserCommand, AdminEnableUserCommand, AdminGetUserCommand, AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Context, LambdaFunctionURLEvent, SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { CircuitOpenError, createBreaker } from '../../../shared/breaker';
import { createService, CrmError, type Caller } from '../../../shared/service';
import type { DeviceRequest, OpName } from '../../../shared/types';
import { isOutage, limits } from './aws';
import { DynamoRepo } from './dynamo';
import { log, traced, withRequest } from './telemetry';

const s3 = new S3Client({ ...limits(3000), requestChecksumCalculation: 'WHEN_REQUIRED' });
const cognito = new CognitoIdentityProviderClient(limits(5000));
const sqs = new SQSClient(limits(3000));
const cognitoGuard = createBreaker();
const cognitoCall = <T>(name: string, fn: () => Promise<T>) => traced(`cognito ${name}`, {}, () => cognitoGuard(fn, isOutage));
const MAX_DEVICE_BODY = 512 * 1024;
const Bucket = process.env.AUDIO_BUCKET!;
const UserPoolId = process.env.USER_POOL_ID!;

const service = createService({
  repo: new DynamoRepo(),
  now: () => new Date(),
  newId: () => randomUUID(),
  newToken: () => randomBytes(32).toString('base64url'),
  hash: async (t) => createHash('sha256').update(t).digest('hex'),
  users: {
    async find(id) {
      const r = await cognitoCall('getUser', () => cognito.send(new AdminGetUserCommand({ UserPoolId, Username: id })));
      const attr = (n: string) => r.UserAttributes?.find((a) => a.Name === n)?.Value;
      return { email: attr('email') ?? id, name: attr('name') };
    },
    async create({ email, name }) {
      try {
        const r = await cognitoCall('create', () => cognito.send(new AdminCreateUserCommand({
          UserPoolId, Username: email, DesiredDeliveryMediums: ['EMAIL'],
          UserAttributes: [
            { Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }, { Name: 'name', Value: name },
          ],
        })));
        return { id: r.User!.Attributes!.find((a) => a.Name === 'sub')!.Value! };
      } catch (e) {
        if ((e as Error).name === 'UsernameExistsException') throw new CrmError('Someone with this email already has an account');
        throw e;
      }
    },
    async setActive(email, active) {
      const who = { UserPoolId, Username: email };
      if (active) { await cognitoCall('enable', () => cognito.send(new AdminEnableUserCommand(who))); return; }
      await cognitoCall('disable', () => cognito.send(new AdminDisableUserCommand(who)));
      await cognitoCall('signOut', () => cognito.send(new AdminUserGlobalSignOutCommand(who)));
    },
  },
  files: {
    // The size is signed too, so a link can't be reused for a bigger file.
    putUrl: (Key, ContentType, ContentLength) =>
      getSignedUrl(s3, new PutObjectCommand({ Bucket, Key, ContentType, ContentLength }), {
        expiresIn: 900, signableHeaders: new Set(['content-type', 'content-length']),
      }),
    getUrl: (Key) => getSignedUrl(s3, new GetObjectCommand({ Bucket, Key }), { expiresIn: 900 }),
    async exists(Key) {
      try { await s3.send(new HeadObjectCommand({ Bucket, Key })); return true; } catch (e) {
        if (['NotFound', 'NoSuchKey'].includes((e as Error).name)) return false;
        throw e;
      }
    },
  },
  enqueue: process.env.JOBS_QUEUE_URL
    ? async (jobId) => {
      await traced('queue send', {}, () => sqs.send(new SendMessageCommand({ QueueUrl: process.env.JOBS_QUEUE_URL, MessageBody: JSON.stringify({ jobId }) })));
    }
    : undefined,
});

interface RpcEvent {
  arguments: { op: string; input?: unknown; key?: string | null };
  identity: { sub: string; claims: Record<string, unknown>; groups?: string[] | null };
}

/** What a caller may see of an error, and how it is logged. Details of our own failures stay in the log. */
function explain(e: unknown): { message: string; code: string } {
  if (e instanceof CrmError) return { message: e.message, code: e.code };
  if (e instanceof CircuitOpenError) return { message: e.message, code: 'UNAVAILABLE' };
  const err = e as Error;
  log('error', 'unexpected error', { error: err.name, detail: err.message, stack: err.stack });
  return { message: 'Something went wrong. Please try again.', code: 'INTERNAL' };
}

/** Runs one request with a trace and writes one summary line about it. */
async function observe<T>(kind: string, op: string, user: string | undefined, work: () => Promise<T>): Promise<{ data: T } | { message: string; code: string }> {
  const start = performance.now();
  let code = 'OK';
  try {
    return { data: await traced(`${kind} ${op}`, { op }, work) };
  } catch (e) {
    const x = explain(e);
    code = x.code;
    return x;
  } finally {
    const ours = code === 'INTERNAL' || code === 'UNAVAILABLE';
    log(ours ? 'error' : 'info', 'request', { kind, op, user, code, failed: ours, ms: Math.round(performance.now() - start) });
  }
}

/** Only real operation names go into the log, not whatever a caller typed. */
const cleanName = (v: unknown) => (typeof v === 'string' && /^[a-zA-Z]{1,30}$/.test(v) ? v : 'invalid');

async function handleRpc(event: RpcEvent) {
  const { op, input, key } = event.arguments;
  const { sub, claims } = event.identity;
  const groups = event.identity.groups ?? (claims['cognito:groups'] as string[] | undefined) ?? [];
  const caller: Caller = { id: sub, isBootstrapAdmin: groups.includes('ADMIN') };
  const r = await observe('rpc', cleanName(op), sub, async () => {
    const parsed = typeof input === 'string' ? JSON.parse(input) : input;
    return service.run(op as OpName, parsed as never, caller, key);
  });
  return JSON.stringify('data' in r ? { ok: true, data: r.data } : { ok: false, error: r.message, code: r.code });
}

const DEVICE_STATUS: Record<string, number> = { UNAUTHENTICATED: 401, RATE_LIMITED: 429, INTERNAL: 500, UNAVAILABLE: 503 };

async function handleDevice(event: LambdaFunctionURLEvent) {
  const reply = (statusCode: number, value: unknown) => {
    const text = JSON.stringify(value);
    const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
    // Android asks for gzip and unpacks it by itself.
    if (text.length < 1024 || !/\bgzip\b/.test(event.headers['accept-encoding'] ?? '')) return { statusCode, headers, body: text };
    return { statusCode, headers: { ...headers, 'content-encoding': 'gzip' }, body: gzipSync(text).toString('base64'), isBase64Encoded: true };
  };
  if (event.requestContext.http.method !== 'POST') return reply(405, { error: 'Use POST' });
  if ((event.body?.length ?? 0) > MAX_DEVICE_BODY) return reply(413, { error: 'Too much data in one request' });
  // Tokens are 32 random bytes. Anything else is turned away before it costs a database read.
  const token = /^Bearer ([\w-]{43})$/.exec(event.headers.authorization ?? '')?.[1];
  if (!token) return reply(401, { error: 'This phone is signed out' });
  let req: DeviceRequest;
  try {
    req = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '{}') as DeviceRequest;
  } catch { return reply(400, { error: 'Invalid request' }); }
  const r = await observe('phone', cleanName(req?.action), undefined, () => service.device(token, req));
  return 'data' in r ? reply(200, r.data) : reply(DEVICE_STATUS[r.code] ?? 400, { error: r.message });
}

/** Background jobs. A job that fails goes back to the queue, and to the dead-letter queue after three tries. */
async function handleJobs(event: SQSEvent): Promise<SQSBatchResponse> {
  const failed: SQSBatchResponse['batchItemFailures'] = [];
  for (const record of event.Records) {
    const r = await observe('job', 'import', undefined, () => service.runJob((JSON.parse(record.body) as { jobId: string }).jobId));
    if (!('data' in r)) failed.push({ itemIdentifier: record.messageId });
  }
  return { batchItemFailures: failed };
}

/** One function serves the CRM (through AppSync), the phones (through its own URL) and the job queue. */
export const handler = (event: RpcEvent | LambdaFunctionURLEvent | SQSEvent, context?: Context) =>
  withRequest(context?.awsRequestId ?? randomUUID(), async () => {
    if ('Records' in event) return handleJobs(event);
    return 'requestContext' in event && event.requestContext?.http ? handleDevice(event) : handleRpc(event as RpcEvent);
  });
