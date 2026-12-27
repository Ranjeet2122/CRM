import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/api';
import outputs from '../config/amplify_outputs.json';
import type { OpName, Ops } from '../../../shared/types';

interface Outputs { version?: string; custom?: { deviceSyncUrl?: string } }
const config = outputs as Outputs;

export const isConfigured = !!config.version;
export const deviceSyncUrl = config.custom?.deviceSyncUrl ?? '';
if (isConfigured) Amplify.configure(outputs as any) /* its type is too deep for TypeScript to compare */;

const RPC = 'mutation Rpc($op: String!, $input: AWSJSON) { rpc(op: $op, input: $input) }';
interface GraphQLClient { graphql(o: { query: string; variables: object }): Promise<unknown> }
let client: GraphQLClient | undefined;

export async function call<K extends OpName>(op: K, input: Ops[K]['in']): Promise<Ops[K]['out']> {
  client ??= generateClient() as unknown as GraphQLClient;
  let out: unknown;
  try {
    const r = await client.graphql({ query: RPC, variables: { op, input: JSON.stringify(input ?? null) } }) as { data: { rpc: unknown } };
    out = r.data.rpc;
  } catch (e) {
    const err = e as Error & { errors?: { message: string }[] };
    throw new Error(err.errors?.[0]?.message ?? err.message ?? 'No internet connection');
  }
  while (typeof out === 'string') out = JSON.parse(out);
  const res = out as { ok: boolean; data: Ops[K]['out']; error?: string };
  if (!res.ok) throw new Error(res.error);
  return res.data;
}
