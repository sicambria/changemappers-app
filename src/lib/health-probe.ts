import type { Prisma } from '@/lib/prisma';

type TransactionRunner = {
  $transaction<R>(
    run: (tx: Prisma.TransactionClient) => Promise<R>,
    options?: { maxWait?: number; timeout?: number },
  ): Promise<R>;
};

export const HEALTH_PROBE_TIMEOUT_MS = 5000;
/** Server-side cancel, below the client deadline so a slow probe does not keep running. */
export const HEALTH_PROBE_STATEMENT_TIMEOUT_MS = 4000;
const HEALTH_PROBE_TRANSACTION_LIMITS = { maxWait: 4000, timeout: 4500 };

export class HealthProbeTimeoutError extends Error {
  constructor() {
    super('Health probe timed out');
    this.name = 'HealthProbeTimeoutError';
  }
}

/** Rejects with HealthProbeTimeoutError if `probe` has not settled within `timeoutMs`; the timer is always cleared. */
export async function withProbeDeadline<T>(probe: PromiseLike<T>, timeoutMs: number = HEALTH_PROBE_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new HealthProbeTimeoutError()), timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve(probe), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs `run` in a transaction whose `statement_timeout` is `ms`. `set_config(..., true)`
 * is transaction-local, so the limit never leaks to the next user of the pooled connection.
 */
export function withStatementTimeout<T>(
  client: TransactionRunner,
  ms: number,
  run: (tx: Prisma.TransactionClient) => PromiseLike<T>,
): Promise<T> {
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('statement_timeout', ${String(ms)}, true)`;
    return run(tx);
  }, HEALTH_PROBE_TRANSACTION_LIMITS);
}
