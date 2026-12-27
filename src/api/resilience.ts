import { createBreaker } from '../../shared/breaker';

/** The request may never have arrived, or the server failed. Trying again can help. */
export class ApiDownError extends Error {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isDown = (e: unknown) => e instanceof ApiDownError;

/** One quiet retry for a hiccup, and a circuit breaker for a real outage. */
export function createResilience({ pauseMs = 1200, ...breaker }: { pauseMs?: number; failures?: number; coolDownMs?: number } = {}) {
  const guard = createBreaker(breaker);
  return <T>(send: () => Promise<T>): Promise<T> => guard(async () => {
    try { return await send(); } catch (e) {
      if (!isDown(e)) throw e;
      await wait(pauseMs);
      return send();
    }
  }, isDown);
}
