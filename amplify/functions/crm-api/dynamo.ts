import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { INDEXES, type IndexName, type Page, type Repo } from '../../../shared/repo';
import type { TableName, Tables } from '../../../shared/types';

export class DynamoRepo implements Repo {
  private db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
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
}
