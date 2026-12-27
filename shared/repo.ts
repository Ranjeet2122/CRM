import type { TableName, Tables } from './types';

/** Indexes the service queries on. The Amplify schema declares the same ones. */
export const INDEXES = {
  leadsByOwner: { table: 'Lead', pk: 'ownerId', sk: 'updatedAt' },
  leadsByPhone: { table: 'Lead', pk: 'phoneKey', sk: null },
  callsByOwner: { table: 'Call', pk: 'ownerId', sk: 'startedAt' },
  callsByLead: { table: 'Call', pk: 'leadId', sk: 'startedAt' },
  callsByDay: { table: 'Call', pk: 'day', sk: 'startedAt' },
  activitiesByLead: { table: 'Activity', pk: 'leadId', sk: 'at' },
  locationsByEmployee: { table: 'LocationPoint', pk: 'employeeId', sk: 'at' },
  devicesByEmployee: { table: 'Device', pk: 'employeeId', sk: null },
} as const;
export type IndexName = keyof typeof INDEXES;
type RowOf<I extends IndexName> = Tables[(typeof INDEXES)[I]['table']];

export interface Page<T> { items: T[]; cursor: string | null }

export interface PageQuery { between?: [string, string]; cursor?: string | null; limit: number; newestFirst?: boolean }

export interface Repo {
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  put<T extends TableName>(table: T, row: Tables[T]): Promise<void>;
  /** Many rows in one round trip. Missing ids are left out; order is not kept. */
  getMany<T extends TableName>(table: T, ids: string[]): Promise<Tables[T][]>;
  putMany<T extends TableName>(table: T, rows: Tables[T][]): Promise<void>;
  /** Writes only if the id is new. Returns false if it already existed. */
  create<T extends TableName>(table: T, row: Tables[T]): Promise<boolean>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]>;
  remove(table: TableName, id: string): Promise<void>;
  scan<T extends TableName>(table: T, cursor?: string | null, limit?: number): Promise<Page<Tables[T]>>;
  /** Rows for one partition, oldest first, optionally between two sort keys (inclusive). */
  query<I extends IndexName>(index: I, pk: string, between?: [string, string]): Promise<RowOf<I>[]>;
  /** One page of a partition. The cursor is only meaningful with the same index and partition. */
  queryPage<I extends IndexName>(index: I, pk: string, q: PageQuery): Promise<Page<RowOf<I>>>;
  /** Adds one to a System counter, safely when many requests do it at once. Returns the new count. */
  increment(id: string, expiresAt: number): Promise<number>;
}

/** In-memory version, used by the tests and by demo mode in the browser. */
export class MemoryRepo implements Repo {
  private data = new Map<TableName, Map<string, any>>();
  private t(table: TableName) {
    if (!this.data.has(table)) this.data.set(table, new Map());
    return this.data.get(table)!;
  }
  async get(table: TableName, id: string) { return structuredClone(this.t(table).get(id) ?? null); }
  async put(table: TableName, row: any) { this.t(table).set(row.id, structuredClone(row)); }
  async getMany(table: TableName, ids: string[]) {
    return structuredClone([...new Set(ids)].map((id) => this.t(table).get(id)).filter(Boolean));
  }
  async putMany(table: TableName, rows: any[]) { for (const r of rows) await this.put(table, r); }
  async create(table: TableName, row: any) {
    if (this.t(table).has(row.id)) return false;
    await this.put(table, row);
    return true;
  }
  async update(table: TableName, id: string, patch: any) {
    const row = this.t(table).get(id);
    if (!row) throw new Error(`${table} ${id} not found`);
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    Object.assign(row, structuredClone(clean));
    return structuredClone(row);
  }
  async remove(table: TableName, id: string) { this.t(table).delete(id); }
  async scan(table: TableName, cursor?: string | null, limit = Infinity) {
    const all = [...this.t(table).values()];
    const from = cursor ? all.findIndex((r) => r.id === cursor) + 1 : 0;
    const items = all.slice(from, from + limit);
    return { items: structuredClone(items), cursor: from + limit < all.length ? items.at(-1).id as string : null };
  }
  async query(index: IndexName, pk: string, between?: [string, string]): Promise<any[]> {
    const ix = INDEXES[index];
    let rows = [...this.t(ix.table).values()].filter((r) => r[ix.pk] === pk);
    const sk = ix.sk;
    if (sk) {
      if (between) rows = rows.filter((r) => r[sk] >= between[0] && r[sk] <= between[1]);
      rows.sort((a, b) => (a[sk] < b[sk] ? -1 : a[sk] > b[sk] ? 1 : 0));
    }
    return structuredClone(rows);
  }
  async queryPage(index: IndexName, pk: string, { between, cursor, limit, newestFirst }: PageQuery) {
    const rows = await this.query(index, pk, between);
    if (newestFirst) rows.reverse();
    const from = cursor ? rows.findIndex((r) => r.id === cursor) + 1 : 0;
    const items = rows.slice(from, from + limit);
    return { items, cursor: from + limit < rows.length ? items.at(-1).id as string : null };
  }
  async increment(id: string, expiresAt: number) {
    const count = (this.t('System').get(id)?.count ?? 0) + 1;
    await this.put('System', { id, count, expiresAt });
    return count;
  }
}
