import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (
  !["127.0.0.1", "localhost", "::1"].includes(databaseUrl.hostname) ||
  databaseUrl.port !== "3307" ||
  databaseUrl.pathname !== "/learn2trades_test"
) {
  throw new Error(
    "Library integration tests require the local learn2trades_test database on port 3307",
  );
}

const databaseName = `learn2trades_library_${process.pid}_test`;
const admin = await mysql.createConnection(databaseUrl.toString());
const targetUrl = new URL(databaseUrl);
targetUrl.pathname = `/${databaseName}`;
let created = false;

try {
  const [serverRows] = await admin.query("SELECT VERSION() AS version, @@port AS port");
  if (!String(serverRows[0].version).startsWith("12.3.") || Number(serverRows[0].port) !== 3307) {
    throw new Error("Library integration tests require MariaDB 12.3 on local port 3307");
  }
  await admin.query(
    `CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  created = true;

  const apiDirectory = path.resolve(__dirname, "..");
  const prismaCli = path.resolve(apiDirectory, "../../node_modules/prisma/build/index.js");
  const migration = spawnSync(
    process.execPath,
    [prismaCli, "migrate", "deploy", "--schema", "prisma/schema.prisma"],
    {
      cwd: apiDirectory,
      env: { ...process.env, DATABASE_URL: targetUrl.toString() },
      encoding: "utf8",
      stdio: "pipe",
    },
  );
  if (migration.status !== 0) {
    throw new Error(`Library test database migration failed (exit ${migration.status})`);
  }

  const target = await mysql.createConnection(targetUrl.toString());
  try {
    for (const [id, level, name, pricePaise] of [
      ["library-package-1", 1, "Starter", 59_900],
      ["library-package-2", 2, "Intern", 119_900],
      ["library-package-3", 3, "Explorer", 249_900],
      ["library-package-4", 4, "Mastery", 599_900],
    ]) {
      await target.execute(
        "INSERT INTO packages (id, level, name, price_paise, gst_rate, created_at, updated_at) VALUES (?, ?, ?, ?, 18, NOW(3), NOW(3))",
        [id, level, name, pricePaise],
      );
    }
    await target.execute(
      "INSERT INTO users (id, user_id, full_name, email, password_hash, referral_code, level, status, created_at, updated_at) VALUES ('library-root-id', 'LT0000001', 'Learn2Trades', 'library-root@example.test', 'library-test-disabled', 'LIBR001', 4, 'active', NOW(3), NOW(3))",
    );
    for (const tier of [1, 2, 3, 4]) {
      await target.execute(
        "INSERT INTO matrix_nodes (id, tier, user_id, sequence_no) VALUES (?, ?, 'library-root-id', 1)",
        [`library-root-${tier}`, tier],
      );
    }
  } finally {
    await target.end();
  }

  const result = spawnSync(
    process.execPath,
    [
      "-r",
      "dotenv/config",
      path.resolve(__dirname, "../../../node_modules/jest/bin/jest.js"),
      "--config",
      path.resolve(__dirname, "../../../jest.config.cjs"),
      "--runInBand",
      "--runTestsByPath",
      "src/routes/library.integration.spec.ts",
    ],
    {
      cwd: apiDirectory,
      env: {
        ...process.env,
        DATABASE_URL: targetUrl.toString(),
        LIBRARY_TEST_DATABASE: databaseName,
        RUN_MARIADB_LIBRARY: "1",
      },
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  if (created) await admin.query(`DROP DATABASE \`${databaseName}\``);
  await admin.end();
}
