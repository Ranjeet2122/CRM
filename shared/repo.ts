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

export interface Repo {
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  put<T extends TableName>(table: T, row: Tables[T]): Promise<void>;
  /** Writes only if the id is new. Returns false if it already existed. */
  create<T extends TableName>(table: T, row: Tables[T]): Promise<boolean>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]>;
  remove(table: TableName, id: string): Promise<void>;
  scan<T extends TableName>(table: T, cursor?: string | null, limit?: number): Promise<Page<Tables[T]>>;
  /** Rows for one partition, oldest first, optionally between two sort keys (inclusive). */
  query<I extends IndexName>(index: I, pk: string, between?: [string, string]): Promise<RowOf<I>[]>;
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
  async scan(table: TableName) {
    return { items: structuredClone([...this.t(table).values()]), cursor: null };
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
}
