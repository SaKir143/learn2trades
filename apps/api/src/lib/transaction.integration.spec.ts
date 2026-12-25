import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { withTransaction } from "./transaction";

function isLocalTestDatabase(): boolean {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return false;
  }

  try {
    const url = new URL(connectionString);
    const databaseName = decodeURIComponent(url.pathname.slice(1));
    return (
      databaseName === "learn2trades_test" &&
      ["127.0.0.1", "localhost", "::1"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

const runMariaDbConcurrencyTest = process.env.RUN_MARIADB_CONCURRENCY === "1";

if (runMariaDbConcurrencyTest && !isLocalTestDatabase()) {
  throw new Error("Concurrency integration test requires the local learn2trades_test database.");
}

const databaseDescribe = runMariaDbConcurrencyTest ? describe : describe.skip;

databaseDescribe("MariaDB transaction concurrency", () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = new PrismaClient();
    const [server] = await prisma.$queryRaw<
      Array<{ version: string; snapshotIsolation: unknown; databaseName: string }>
    >`SELECT VERSION() AS version, @@innodb_snapshot_isolation AS snapshotIsolation, DATABASE() AS databaseName`;

    expect(server.databaseName).toBe("learn2trades_test");
    expect(server.version).toMatch(/^12\.3\./);
    expect(["ON", "1", "TRUE"]).toContain(String(server.snapshotIsolation).toUpperCase());
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("retries a concurrent snapshot write conflict without losing either update", async () => {
    const uniqueKey = `transaction-concurrency-${randomUUID()}`;
    const job = await prisma.job.create({
      data: { type: "transaction-concurrency-test", payload: {}, uniqueKey },
    });
    const callbackRuns = [0, 0];
    let initialReaders = 0;
    let releaseInitialReaders = () => {};
    const readersReady = new Promise<void>((resolve) => {
      releaseInitialReaders = resolve;
    });

    try {
      const updateAttempts = [0, 1].map((worker) =>
        withTransaction(prisma, async (transaction) => {
          callbackRuns[worker] += 1;
          const snapshot = await transaction.job.findUnique({
            where: { id: job.id },
            select: { attempts: true },
          });
          if (!snapshot) {
            throw new Error("Concurrency test job disappeared.");
          }

          if (callbackRuns[worker] === 1) {
            initialReaders += 1;
            if (initialReaders === 2) {
              releaseInitialReaders();
            }
            await readersReady;
          }

          return transaction.job.update({
            where: { id: job.id },
            data: { attempts: snapshot.attempts + 1 },
            select: { attempts: true },
          });
        }),
      );

      await Promise.all(updateAttempts);
      const finalJob = await prisma.job.findUnique({
        where: { id: job.id },
        select: { attempts: true },
      });

      expect(finalJob?.attempts).toBe(2);
      expect(callbackRuns.some((runs) => runs > 1)).toBe(true);
    } finally {
      await prisma.job.deleteMany({ where: { uniqueKey } });
    }
  });
});
