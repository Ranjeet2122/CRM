import type { Page, PageQuery, Repo } from './repo';
import type { Call } from './types';

const TTL_MS = 30_000;
const MAX_ENTRIES = 300;

/**
 * Read cache for finished days of calls, the heaviest thing the dashboard asks for.
 * It lives in the server's memory. A version number per day, kept in the database, is raised on every
 * change to a call, so all server copies stop using an old answer as soon as someone edits one.
 */
export function withCallCache(repo: Repo, today: () => string, now: () => number = Date.now): Repo {
  const cache = new Map<string, { until: number; page: Page<Call> }>();
  const versionId = (day: string) => `calls-version:${day}`;
  const touch = async (day?: string) => {
    if (day && day < today()) await repo.increment(versionId(day), Math.floor(now() / 1000) + 86_400);
  };

  const queryPage = async (index: string, pk: string, q: PageQuery) => {
    if (index !== 'callsByDay' || pk >= today()) return repo.queryPage(index as 'callsByDay', pk, q);
    const version = (await repo.get('System', versionId(pk)))?.count ?? 0;
    const key = `${pk}|${version}|${q.cursor ?? ''}|${q.limit}|${q.newestFirst ? 1 : 0}`;
    const hit = cache.get(key);
    if (hit && hit.until > now()) return structuredClone(hit.page);
    const page = await repo.queryPage('callsByDay', pk, q);
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(key, { until: now() + TTL_MS, page: structuredClone(page) });
    return page;
  };

  const overrides: Partial<Repo> = {
    queryPage: queryPage as Repo['queryPage'],
    async update(table, id, patch) {
      const row = await repo.update(table, id, patch);
      if (table === 'Call') await touch((row as unknown as Call).day);
      return row;
    },
    async create(table, row) {
      const made = await repo.create(table, row);
      if (made && table === 'Call') await touch((row as unknown as Call).day);
      return made;
    },
  };
  return new Proxy(repo, {
    get(target, key) {
      const own = overrides[key as keyof Repo] ?? Reflect.get(target, key);
      return typeof own === 'function' ? own.bind(target) : own;
    },
  });
}
