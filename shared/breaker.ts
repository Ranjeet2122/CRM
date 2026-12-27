/** The service behind the breaker keeps failing, so we stop asking for a moment. */
export class CircuitOpenError extends Error {
  constructor() {
    super('The CRM is not reachable right now. It will try again in a few seconds.');
    this.name = 'CircuitOpenError';
  }
}

interface Options { failures?: number; coolDownMs?: number; now?: () => number }

/**
 * Circuit breaker. After several failures in a row it refuses calls at once instead of letting
 * everyone wait for a timeout. When the pause ends, a single trial call decides if it closes again.
 */
export function createBreaker({ failures = 5, coolDownMs = 10_000, now = Date.now }: Options = {}) {
  let failed = 0;
  let openUntil = 0;
  let trial = false;
  return async function guard<T>(fn: () => Promise<T>, isOutage: (e: unknown) => boolean = () => true): Promise<T> {
    if (failed >= failures && (trial || now() < openUntil)) throw new CircuitOpenError();
    const isTrial = failed >= failures;
    if (isTrial) trial = true;
    try {
      const r = await fn();
      failed = 0;
      return r;
    } catch (e) {
      // "Not allowed" or "not found" means the service is alive.
      if (isOutage(e)) { failed++; openUntil = now() + coolDownMs; } else failed = 0;
      throw e;
    } finally { if (isTrial) trial = false; }
  };
}
