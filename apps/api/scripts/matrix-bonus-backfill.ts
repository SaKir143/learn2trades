import { prisma } from "../src/lib/prisma.js";
import {
  applyMatrixBonusBackfill,
  assertSafeMatrixBonusBackfillDatabase,
  previewMatrixBonusBackfill,
  verifyMatrixBonusBackfillTarget,
} from "../src/services/matrix-bonus-backfill.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && !["--dry-run", "--apply"].includes(args[0]!))) {
    throw new Error("Usage: npm run matrix:bonus-backfill -- [--dry-run|--apply]");
  }
  assertSafeMatrixBonusBackfillDatabase(process.env.DATABASE_URL, process.env.NODE_ENV);
  const target = await verifyMatrixBonusBackfillTarget();
  const report =
    args[0] === "--apply" ? await applyMatrixBonusBackfill() : await previewMatrixBonusBackfill();
  console.log(JSON.stringify({ target, ...report }, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
