import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand, BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { createBreaker } from '../../../shared/breaker';
import { INDEXES, type IndexName, type Page, type PageQuery, type Repo } from '../../../shared/repo';
import { CrmError } from '../../../shared/service';
import type { TableName, Tables } from '../../../shared/types';
import { isOutage, limits } from './aws';
import { traced } from './telemetry';

const guard = createBreaker();
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

export class DynamoRepo implements Repo {
  private client = DynamoDBDocumentClient.from(new DynamoDBClient(limits(3000)), { marshallOptions: { removeUndefinedValues: true } });
  /** Every database call goes through here: timed for tracing, and refused quickly while DynamoDB is failing. */
  private db = {
    send: ((command: { constructor: { name: string }; input: { TableName?: string } }) =>
      traced(`db ${command.constructor.name.replace('Command', '')}`, { table: command.input.TableName?.split('-')[0] ?? 'many' }, () =>
        guard(() => this.client.send(command as never), isOutage))) as unknown as DynamoDBDocumentClient['send'],
  };
  private name(table: TableName) {
    const n = process.env[`TABLE_${table.toUpperCase()}`];
    if (!n) throw new Error(`Table name for ${table} is not configured`);
    return n;
  }
  /** AppSync models need these columns, so rows stay readable from the Amplify console. */
  private stamp(table: TableName, row: object) {
    const now = new Date().toISOString();
    return { createdAt: now, updatedAt: now, ...row, __typename: table };
  }

  async get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null> {
    const r = await this.db.send(new GetCommand({ TableName: this.name(table), Key: { id }, ConsistentRead: true }));
    return (r.Item as Tables[T] | undefined) ?? null;
  }

  async put<T extends TableName>(table: T, row: Tables[T]) {
    await this.db.send(new PutCommand({ TableName: this.name(table), Item: this.stamp(table, row) }));
  }

  async getMany<T extends TableName>(table: T, ids: string[]): Promise<Tables[T][]> {
    const name = this.name(table);
    const pages = await Promise.all(chunks([...new Set(ids)], 100).map(async (part) => {
      const rows: Tables[T][] = [];
      let keys: Record<string, unknown>[] = part.map((id) => ({ id }));
      for (let tries = 0; keys.length; tries++) {
        if (tries > 5) throw new Error('DynamoDB kept leaving keys unread');
        if (tries) await pause(50 * 2 ** tries);
        const r = await this.db.send(new BatchGetCommand({ RequestItems: { [name]: { Keys: keys, ConsistentRead: true } } }));
        rows.push(...((r.Responses?.[name] ?? []) as Tables[T][]));
        keys = r.UnprocessedKeys?.[name]?.Keys ?? [];
      }
      return rows;
    }));
    return pages.flat();
  }

  async putMany<T extends TableName>(table: T, rows: Tables[T][]) {
    const name = this.name(table);
    await Promise.all(chunks(rows, 25).map(async (part) => {
      let todo: object[] = part.map((row) => ({ PutRequest: { Item: this.stamp(table, row) } }));
      for (let tries = 0; todo.length; tries++) {
        if (tries > 5) throw new Error('DynamoDB kept leaving rows unwritten');
        if (tries) await pause(50 * 2 ** tries);
        const r = await this.db.send(new BatchWriteCommand({ RequestItems: { [name]: todo } }));
        todo = r.UnprocessedItems?.[name] ?? [];
      }
    }));
  }

  async create<T extends TableName>(table: T, row: Tables[T]) {
    try {
      await this.db.send(new PutCommand({
        TableName: this.name(table), Item: this.stamp(table, row), ConditionExpression: 'attribute_not_exists(id)',
      }));
      return true;
    } catch (e) {
      if ((e as Error).name === 'ConditionalCheckFailedException') return false;
      throw e;
    }
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]> {
    const entries = Object.entries({ updatedAt: new Date().toISOString(), ...patch })
      .filter(([k, v]) => v !== undefined && k !== 'id');
    const r = await this.db.send(new UpdateCommand({
      TableName: this.name(table),
      Key: { id },
      ConditionExpression: 'attribute_exists(id)',
      UpdateExpression: `SET ${entries.map((_, i) => `#k${i} = :v${i}`).join(', ')}`,
      ExpressionAttributeNames: Object.fromEntries(entries.map(([k], i) => [`#k${i}`, k])),
      ExpressionAttributeValues: Object.fromEntries(entries.map(([, v], i) => [`:v${i}`, v])),
      ReturnValues: 'ALL_NEW',
    }));
    return r.Attributes as Tables[T];
  }

  async remove(table: TableName, id: string) {
    await this.db.send(new DeleteCommand({ TableName: this.name(table), Key: { id } }));
  }

  async scan<T extends TableName>(table: T, cursor?: string | null, limit?: number): Promise<Page<Tables[T]>> {
    const items: Tables[T][] = [];
    let start: Record<string, unknown> | undefined = cursor ? { id: cursor } : undefined;
    do {
      const r = await this.db.send(new ScanCommand({
        TableName: this.name(table), ExclusiveStartKey: start, Limit: limit ? limit - items.length : undefined,
      }));
      items.push(...((r.Items ?? []) as Tables[T][]));
      start = r.LastEvaluatedKey;
    } while (start && (!limit || items.length < limit));
    return { items, cursor: (start?.id as string | undefined) ?? null };
  }

  async query<I extends IndexName>(index: I, pk: string, between?: [string, string]) {
    const ix = INDEXES[index];
    const ranged = between && ix.sk;
    const items: unknown[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const r = await this.db.send(new QueryCommand({
        TableName: this.name(ix.table),
        IndexName: index,
        KeyConditionExpression: ranged ? '#pk = :pk AND #sk BETWEEN :a AND :b' : '#pk = :pk',
        ExpressionAttributeNames: ranged ? { '#pk': ix.pk, '#sk': ix.sk! } : { '#pk': ix.pk },
        ExpressionAttributeValues: ranged ? { ':pk': pk, ':a': between[0], ':b': between[1] } : { ':pk': pk },
        ExclusiveStartKey: start,
      }));
      items.push(...(r.Items ?? []));
      start = r.LastEvaluatedKey;
    } while (start);
    return items as Tables[(typeof INDEXES)[I]['table']][];
  }

  async queryPage<I extends IndexName>(index: I, pk: string, { between, cursor, limit, newestFirst }: PageQuery) {
    const ix = INDEXES[index];
    const ranged = between && ix.sk;
    const r = await this.db.send(new QueryCommand({
      TableName: this.name(ix.table),
      IndexName: index,
      KeyConditionExpression: ranged ? '#pk = :pk AND #sk BETWEEN :a AND :b' : '#pk = :pk',
      ExpressionAttributeNames: ranged ? { '#pk': ix.pk, '#sk': ix.sk! } : { '#pk': ix.pk },
      ExpressionAttributeValues: ranged ? { ':pk': pk, ':a': between[0], ':b': between[1] } : { ':pk': pk },
      ExclusiveStartKey: cursor ? this.startKey(ix, pk, cursor) : undefined,
      Limit: limit,
      ScanIndexForward: !newestFirst,
    }));
    const last = r.LastEvaluatedKey;
    return {
      items: (r.Items ?? []) as Tables[(typeof INDEXES)[I]['table']][],
      cursor: last ? Buffer.from(JSON.stringify([last.id, ix.sk ? last[ix.sk] : null])).toString('base64url') : null,
    };
  }
  /** The partition always comes from us, never from the cursor, so a changed cursor can't reach someone else's rows. */
  private startKey(ix: { pk: string; sk: string | null }, pk: string, cursor: string) {
    try {
      const [id, sk] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown[];
      if (typeof id === 'string' && (!ix.sk || typeof sk === 'string')) return { id, [ix.pk]: pk, ...(ix.sk ? { [ix.sk]: sk } : {}) };
    } catch { /* falls through */ }
    throw new CrmError('That page does not exist');
  }

  async increment(id: string, expiresAt: number) {
    const now = new Date().toISOString();
    const r = await this.db.send(new UpdateCommand({
      TableName: this.name('System'),
      Key: { id },
      UpdateExpression: 'ADD #c :one SET #e = :e, #u = :now, #n = if_not_exists(#n, :now), #t = :t',
      ExpressionAttributeNames: { '#c': 'count', '#e': 'expiresAt', '#u': 'updatedAt', '#n': 'createdAt', '#t': '__typename' },
      ExpressionAttributeValues: { ':one': 1, ':e': expiresAt, ':now': now, ':t': 'System' },
      ReturnValues: 'UPDATED_NEW',
    }));
    return Number(r.Attributes!.count);
  }
}
