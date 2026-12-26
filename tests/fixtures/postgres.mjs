import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const POSTGRES_IMAGE = "postgres:18.6-bookworm";
const SESSION_MIGRATION = new URL("../../db/session-store/001_create_sessions.sql", import.meta.url);

function runDocker(args, options = {}) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options }).trim();
}

async function connectWithRetry(connectionString, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    const client = new Client({ connectionString });
    try {
      await client.connect();
      return client;
    } catch (error) {
      lastError = error;
      await client.end().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`PostgreSQL fixture did not become ready: ${lastError instanceof Error ? lastError.message : "unknown error"}`);
}

export async function startPostgresFixture(options = {}) {
  const containerName =
    options.containerName ?? `gym-web-pg-${process.pid}-${randomBytes(4).toString("hex")}`;
  const adminPassword = options.adminPassword ?? randomBytes(18).toString("hex");
  const webPassword = options.webPassword ?? randomBytes(18).toString("hex");
  const hostPort = options.port === undefined ? null : Number(options.port);

  runDocker([
    "run",
    "--rm",
    "-d",
    "--name",
    containerName,
    "-e",
    `POSTGRES_PASSWORD=${adminPassword}`,
    "-e",
    "POSTGRES_USER=postgres",
    "-p",
    hostPort === null ? "127.0.0.1::5432" : `127.0.0.1:${hostPort}:5432`,
    POSTGRES_IMAGE,
  ]);

  const cleanup = () => {
    try {
      runDocker(["rm", "-f", containerName], { stdio: "ignore" });
    } catch {
      // The container may already have been removed by the test or Docker.
    }
  };

  try {
    const portOutput = runDocker(["port", containerName, "5432/tcp"]).split("\n")[0];
    const publishedPort = Number(portOutput.slice(portOutput.lastIndexOf(":") + 1));
    const port = hostPort === null ? publishedPort : hostPort;
    if (!port) throw new Error("Could not determine the PostgreSQL fixture port.");

    const adminUrl = `postgresql://postgres:${adminPassword}@127.0.0.1:${port}/postgres`;
    const admin = await connectWithRetry(adminUrl);
    try {
      await admin.query(`CREATE ROLE gym_web LOGIN PASSWORD '${webPassword}'`);
      await admin.query("CREATE DATABASE gym_one_sessions");
      await admin.query("CREATE DATABASE gym_one_fitness");
      await admin.query(
        "REVOKE CONNECT ON DATABASE gym_one_sessions, gym_one_fitness, postgres, template1 FROM PUBLIC",
      );
      await admin.query("GRANT CONNECT ON DATABASE gym_one_sessions TO gym_web");
    } finally {
      await admin.end();
    }

    const sessionsAdminUrl = `postgresql://postgres:${adminPassword}@127.0.0.1:${port}/gym_one_sessions`;
    const sessionsAdmin = await connectWithRetry(sessionsAdminUrl);
    try {
      const sql = await readFile(fileURLToPath(SESSION_MIGRATION), "utf8");
      await sessionsAdmin.query(sql);
      await sessionsAdmin.query("GRANT USAGE ON SCHEMA web TO gym_web");
      await sessionsAdmin.query(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA web TO gym_web",
      );
      await sessionsAdmin.query(
        "ALTER DEFAULT PRIVILEGES IN SCHEMA web GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gym_web",
      );
    } finally {
      await sessionsAdmin.end();
    }

    const sessionsUrl = `postgresql://gym_web:${webPassword}@127.0.0.1:${port}/gym_one_sessions`;
    return {
      containerName,
      port,
      adminUrl,
      sessionsAdminUrl,
      sessionsUrl,
      otherDatabaseName: "gym_one_fitness",
      stop: cleanup,
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}
