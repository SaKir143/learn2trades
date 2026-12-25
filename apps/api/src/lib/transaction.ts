import { setTimeout as sleep } from "node:timers/promises";
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 10;
const RETRYABLE_CODES = new Set(["P2034", "ER_LOCK_DEADLOCK", "ER_CHECKREAD", "1213", "1020"]);

export interface TransactionRunner<TTransaction> {
  $transaction<TResult>(
    operation: (transaction: TTransaction) => Promise<TResult>,
  ): Promise<TResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRetryableConflict(error: unknown, depth = 0): boolean {
  if (!isRecord(error) || depth > 2) {
    return false;
  }

  const codes = [error.code, error.errno, error.originalCode];
  if (codes.some((code) => code !== undefined && RETRYABLE_CODES.has(String(code).toUpperCase()))) {
    return true;
  }

  const sqlStates = [error.sqlState, error.sqlstate];
  if (sqlStates.some((state) => String(state).toUpperCase() === "40001")) {
    return true;
  }

  if (
    typeof error.message === "string" &&
    new RegExp(
      `\\bMysqlError\\s*\\{\\s*code:\\s*(?:${[...RETRYABLE_CODES].join("|")})\\b`,
      "i",
    ).test(error.message)
  ) {
    return true;
  }

  return [error.meta, error.cause, error.originalError].some((nested) =>
    isRetryableConflict(nested, depth + 1),
  );
}

/**
 * The callback may run up to four times. Keep it database-only; make external
 * payment, email, and other service calls after this helper succeeds.
 */
export async function withTransaction<TTransaction, TResult>(
  runner: TransactionRunner<TTransaction>,
  operation: (transaction: TTransaction) => Promise<TResult>,
): Promise<TResult> {
  let retries = 0;

  for (;;) {
    try {
      return await runner.$transaction(operation);
    } catch (error) {
      if (!isRetryableConflict(error) || retries >= MAX_RETRIES) {
        throw error;
      }

      await sleep(RETRY_DELAY_MS * 2 ** retries);
      retries += 1;
    }
  }
}
