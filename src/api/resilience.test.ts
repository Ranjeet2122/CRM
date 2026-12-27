import { expect, it } from 'vitest';
import { ApiDownError, createResilience } from './resilience';

it('retries a lost connection once, and leaves real answers alone', async () => {
  const send = createResilience({ pauseMs: 0 });
  let n = 0;
  expect(await send(async () => { if (++n === 1) throw new ApiDownError('offline'); return n; })).toBe(2);
  n = 0;
  await expect(send(async () => { n++; throw new Error('Lead not found'); })).rejects.toThrow('Lead not found');
  expect(n).toBe(1);
});

it('stops asking while the CRM is down', async () => {
  const send = createResilience({ pauseMs: 0, failures: 2, coolDownMs: 60_000 });
  let n = 0;
  const down = () => send(async () => { n++; throw new ApiDownError('offline'); });
  for (let i = 0; i < 2; i++) await expect(down()).rejects.toThrow('offline');
  await expect(down()).rejects.toThrow('not reachable');
  expect(n).toBe(4);
});
