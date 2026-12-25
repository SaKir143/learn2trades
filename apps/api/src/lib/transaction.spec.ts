import { withTransaction, type TransactionRunner } from "./transaction";

type FakeTransaction = { invocation: number };

function conflictError(code: string): Error & { code: string } {
  return Object.assign(new Error("transaction conflict"), { code });
}

describe("withTransaction", () => {
  it("retries simultaneous transactions after a conflict", async () => {
    let invocations = 0;
    let firstTransactionsReady = 0;
    let releaseFirstTransactions = () => {};
    const firstTransactionBarrier = new Promise<void>((resolve) => {
      releaseFirstTransactions = resolve;
    });

    const runner: TransactionRunner<FakeTransaction> = {
      async $transaction<TResult>(operation: (transaction: FakeTransaction) => Promise<TResult>) {
        const invocation = ++invocations;
        const result = await operation({ invocation });

        if (invocation <= 2) {
          firstTransactionsReady += 1;
          if (firstTransactionsReady === 2) {
            releaseFirstTransactions();
          }
          await firstTransactionBarrier;

          if (invocation === 1) {
            throw conflictError("P2034");
          }
        }

        return result;
      },
    };

    const results = await Promise.all([
      withTransaction(runner, async ({ invocation }) => invocation),
      withTransaction(runner, async ({ invocation }) => invocation),
    ]);

    expect(results).toEqual([3, 2]);
    expect(invocations).toBe(3);
  });

  it.each(["ER_CHECKREAD", "1020", "ER_LOCK_DEADLOCK", "1213", "40001"])(
    "retries MariaDB conflict code %s",
    async (code) => {
      let invocations = 0;
      const runner: TransactionRunner<FakeTransaction> = {
        async $transaction<TResult>(operation: (transaction: FakeTransaction) => Promise<TResult>) {
          invocations += 1;
          if (invocations === 1) {
            if (code === "40001") {
              throw Object.assign(new Error("serialization conflict"), {
                sqlState: code,
              });
            }
            throw conflictError(code);
          }

          return operation({ invocation: invocations });
        },
      };

      await expect(withTransaction(runner, async ({ invocation }) => invocation)).resolves.toBe(2);
      expect(invocations).toBe(2);
    },
  );

  it.each(["1020", "1213"])("retries Prisma-wrapped MariaDB code %s", async (code) => {
    let invocations = 0;
    const runner: TransactionRunner<FakeTransaction> = {
      async $transaction<TResult>(operation: (transaction: FakeTransaction) => Promise<TResult>) {
        invocations += 1;
        if (invocations === 1) {
          throw new Error(
            `ConnectorError(Server(MysqlError { code: ${code}, message: "transaction conflict", state: "HY000" }))`,
          );
        }

        return operation({ invocation: invocations });
      },
    };

    await expect(withTransaction(runner, async ({ invocation }) => invocation)).resolves.toBe(2);
    expect(invocations).toBe(2);
  });

  it("stops after the configured retry limit", async () => {
    const failure = conflictError("P2034");
    let invocations = 0;
    const runner: TransactionRunner<FakeTransaction> = {
      async $transaction<TResult>(operation: (transaction: FakeTransaction) => Promise<TResult>) {
        invocations += 1;
        await operation({ invocation: invocations });
        throw failure;
      },
    };

    await expect(withTransaction(runner, async ({ invocation }) => invocation)).rejects.toBe(
      failure,
    );
    expect(invocations).toBe(4);
  });

  it("does not retry non-conflict errors", async () => {
    const failure = conflictError("P2028");
    let invocations = 0;
    const runner: TransactionRunner<FakeTransaction> = {
      async $transaction<TResult>(operation: (transaction: FakeTransaction) => Promise<TResult>) {
        invocations += 1;
        await operation({ invocation: invocations });
        throw failure;
      },
    };

    await expect(withTransaction(runner, async ({ invocation }) => invocation)).rejects.toBe(
      failure,
    );
    expect(invocations).toBe(1);
  });
});
