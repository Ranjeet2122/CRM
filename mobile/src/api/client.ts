import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/api';
import outputs from '../config/amplify_outputs.json';
import { WRITE_OPS, type OpName, type Ops } from '../../../shared/types';

interface Outputs { version?: string; custom?: { deviceSyncUrl?: string } }
const config = outputs as Outputs;

export const isConfigured = !!config.version;
export const deviceSyncUrl = config.custom?.deviceSyncUrl ?? '';
if (isConfigured) Amplify.configure(outputs as any) /* its type is too deep for TypeScript to compare */;

const RPC = 'mutation Rpc($op: String!, $input: AWSJSON, $key: String) { rpc(op: $op, input: $input, key: $key) }';
interface GraphQLClient { graphql(o: { query: string; variables: object }): Promise<unknown> }
let client: GraphQLClient | undefined;
const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;

export async function call<K extends OpName>(op: K, input: Ops[K]['in']): Promise<Ops[K]['out']> {
  client ??= generateClient() as unknown as GraphQLClient;
  // The same key on both tries, so a save on a weak connection can't happen twice.
  const variables = { op, input: JSON.stringify(input ?? null), key: WRITE_OPS.has(op) ? newKey() : undefined };
  const send = async () => (await client!.graphql({ query: RPC, variables }) as { data: { rpc: unknown } }).data.rpc;
  const isOffline = (e: unknown) => /network/i.test(`${(e as Error).name} ${(e as { errors?: { message: string }[] }).errors?.[0]?.message ?? (e as Error).message}`);
  let out: unknown;
  try {
    out = await send().catch(async (e) => {
      if (!isOffline(e)) throw e;
      await new Promise<void>((r) => { setTimeout(() => r(), 1200); });
      return send();
    });
  } catch (e) {
    const err = e as Error & { errors?: { message: string }[] };
    throw new Error(err.errors?.[0]?.message ?? err.message ?? 'No internet connection');
  }
  while (typeof out === 'string') out = JSON.parse(out);
  const res = out as { ok: boolean; data: Ops[K]['out']; error?: string };
  if (!res.ok) throw new Error(res.error);
  return res.data;
}
