/** Time limits for calls to AWS. The function itself stops at 29 seconds, so nothing may wait longer than that. */
export const limits = (requestTimeout: number) => ({
  maxAttempts: 3,
  requestHandler: { connectionTimeout: 1500, requestTimeout, throwOnRequestTimeout: true },
});

/** True when AWS itself is failing, false when it answered that our request was wrong. */
export function isOutage(e: unknown): boolean {
  const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
  const status = err.$metadata?.httpStatusCode;
  return !status || status >= 500 || /Throttl|ProvisionedThroughput|TooManyRequests/.test(err.name ?? '');
}
