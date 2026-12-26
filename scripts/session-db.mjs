import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const action = process.argv[2];
const files = {
  apply: new URL("../db/session-store/001_create_sessions.sql", import.meta.url),
  rollback: new URL("../db/session-store/001_rollback.sql", import.meta.url),
};
const file = files[action];
if (!file) {
  console.error("Usage: node scripts/session-db.mjs apply|rollback");
  process.exit(2);
}

const connectionString = process.env.SESSION_MIGRATION_DATABASE_URL;
if (!connectionString) {
  console.error("SESSION_MIGRATION_DATABASE_URL must be set for a temporary migration connection.");
  process.exit(2);
}

const sql = await readFile(fileURLToPath(file), "utf8");
const client = new Client({ connectionString });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  console.log(`Session store ${action} complete.`);
} catch {
  await client.query("ROLLBACK").catch(() => undefined);
  console.error(`Session store ${action} failed. Check the migration connection and database logs.`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
