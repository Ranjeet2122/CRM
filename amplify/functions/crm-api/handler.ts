import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  AdminCreateUserCommand, AdminDisableUserCommand, AdminEnableUserCommand, AdminGetUserCommand, AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { LambdaFunctionURLEvent } from 'aws-lambda';
import { createService, CrmError, type Caller } from '../../../shared/service';
import type { DeviceRequest, OpName } from '../../../shared/types';
import { DynamoRepo } from './dynamo';

const s3 = new S3Client({ requestChecksumCalculation: 'WHEN_REQUIRED' });
const cognito = new CognitoIdentityProviderClient({});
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
      const r = await cognito.send(new AdminGetUserCommand({ UserPoolId, Username: id }));
      const attr = (n: string) => r.UserAttributes?.find((a) => a.Name === n)?.Value;
      return { email: attr('email') ?? id, name: attr('name') };
    },
    async create({ email, name }) {
      try {
        const r = await cognito.send(new AdminCreateUserCommand({
          UserPoolId, Username: email, DesiredDeliveryMediums: ['EMAIL'],
          UserAttributes: [
            { Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }, { Name: 'name', Value: name },
          ],
        }));
        return { id: r.User!.Attributes!.find((a) => a.Name === 'sub')!.Value! };
      } catch (e) {
        if ((e as Error).name === 'UsernameExistsException') throw new CrmError('Someone with this email already has an account');
        throw e;
      }
    },
    async setActive(email, active) {
      const who = { UserPoolId, Username: email };
      if (active) { await cognito.send(new AdminEnableUserCommand(who)); return; }
      await cognito.send(new AdminDisableUserCommand(who));
      await cognito.send(new AdminUserGlobalSignOutCommand(who));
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
});

interface RpcEvent {
  arguments: { op: string; input?: unknown };
  identity: { sub: string; claims: Record<string, unknown>; groups?: string[] | null };
}

/** Hide internals from callers, keep the detail in the logs. */
function safeMessage(e: unknown): string {
  if (e instanceof CrmError) return e.message;
  console.error(e);
  return 'Something went wrong. Please try again.';
}

async function handleRpc(event: RpcEvent) {
  const { op, input } = event.arguments;
  const { sub, claims } = event.identity;
  const groups = event.identity.groups ?? (claims['cognito:groups'] as string[] | undefined) ?? [];
  const caller: Caller = {
    id: sub, isBootstrapAdmin: groups.includes('ADMIN'),
  };
  try {
    const parsed = typeof input === 'string' ? JSON.parse(input) : input;
    return JSON.stringify({ ok: true, data: await service.run(op as OpName, parsed as never, caller) });
  } catch (e) {
    return JSON.stringify({ ok: false, error: safeMessage(e) });
  }
}

async function handleDevice(event: LambdaFunctionURLEvent) {
  const reply = (statusCode: number, body: unknown) =>
    ({ statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (event.requestContext.http.method !== 'POST') return reply(405, { error: 'Use POST' });
  try {
    const token = (event.headers.authorization ?? '').replace(/^Bearer /, '');
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '{}';
    return reply(200, await service.device(token, JSON.parse(raw) as DeviceRequest));
  } catch (e) {
    if (e instanceof SyntaxError) return reply(400, { error: 'Invalid request' });
    if (e instanceof CrmError) return reply(e.code === 'UNAUTHENTICATED' ? 401 : 400, { error: e.message });
    return reply(500, { error: safeMessage(e) });
  }
}

/** One function serves both the CRM (through AppSync) and the phones (through its own URL). */
export const handler = async (event: RpcEvent | LambdaFunctionURLEvent) =>
  'requestContext' in event && event.requestContext?.http ? handleDevice(event) : handleRpc(event as RpcEvent);
