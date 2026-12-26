import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createCsrfToken, hashOpaque, randomToken, type SessionBundle } from "@/server/session-crypto";
import { SessionStore } from "@/server/session-store";
import { startPostgresFixture } from "../fixtures/postgres.mjs";

const secret = "fictional-integration-session-key-with-32-chars";
type PostgresFixture = {
  adminUrl: string;
  sessionsAdminUrl: string;
  sessionsUrl: string;
  otherDatabaseName: string;
  stop: () => void;
};

const start = new Date("2026-12-26T12:00:00.000Z").getTime();
let nowMs = start;
let postgres: PostgresFixture;
let store: SessionStore;
let admin: Client;

function bundle(overrides: Partial<SessionBundle> = {}): SessionBundle {
  return {
    issuer: "http://localhost:5101",
    subject: "fictional-foundation-user",
    accessToken: "fictional-access-token-marker",
    refreshToken: "fictional-refresh-token-marker",
    idToken: "fictional-id-token-marker",
    accessTokenExpiresAt: nowMs + 900_000,
    csrfToken: createCsrfToken(),
    ...overrides,
  };
}

beforeAll(async () => {
  postgres = await startPostgresFixture();
  store = new SessionStore({
    connectionString: postgres.sessionsUrl,
    secret,
    now: () => new Date(nowMs),
    idleTtlMs: 1000,
    absoluteTtlMs: 5000,
    transactionTtlMs: 1000,
  });
  admin = new Client({ connectionString: postgres.sessionsAdminUrl });
  await admin.connect();
});

beforeEach(async () => {
  nowMs = start;
  await admin.query("DELETE FROM web.sessions");
  await admin.query("DELETE FROM web.auth_transactions");
});

afterAll(async () => {
  await admin?.end().catch(() => undefined);
  await store?.close().catch(() => undefined);
  postgres?.stop();
});

describe("PostgreSQL session store", () => {
  it("uses a runtime role limited to the session database and blocks DDL", async () => {
    const web = new Client({ connectionString: postgres.sessionsUrl });
    await web.connect();
    try {
      const current = await web.query("SELECT current_user");
      expect(current.rows[0].current_user).toBe("gym_web");
      await expect(web.query("CREATE TABLE web.forbidden (id integer)")).rejects.toThrow(/permission denied/i);
    } finally {
      await web.end();
    }

    const otherUrl = postgres.sessionsUrl.replace("/gym_one_sessions", `/${postgres.otherDatabaseName}`);
    const other = new Client({ connectionString: otherUrl });
    await expect(other.connect()).rejects.toThrow(/permission denied|does not exist/i);
    await other.end().catch(() => undefined);
  });

  it("stores encrypted session payloads with hashed identifiers and revokes invalid rows", async () => {
    const created = await store.createSession(bundle(), { now: new Date(nowMs) });
    const rows = await admin.query("SELECT id_hash, payload FROM web.sessions");
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0].id_hash).toBe(hashOpaque(created.id));
    expect(rows.rows[0].id_hash).not.toContain(created.id);
    expect(rows.rows[0].payload).not.toContain("fictional-access-token-marker");
    expect(rows.rows[0].payload).not.toContain("fictional-refresh-token-marker");
    expect(rows.rows[0].payload).not.toContain("fictional-foundation-user");
    expect(rows.rows[0].payload).not.toContain("fictional-csrf");

    const loaded = await store.getSession(created.id, { now: new Date(nowMs) });
    expect(loaded?.bundle).toMatchObject({
      issuer: "http://localhost:5101",
      subject: "fictional-foundation-user",
      accessToken: "fictional-access-token-marker",
    });

    await admin.query("UPDATE web.sessions SET payload = 'tampered'");
    await expect(store.getSession(created.id, { now: new Date(nowMs) })).resolves.toBeNull();
    const afterTamper = await admin.query("SELECT count(*)::int AS count FROM web.sessions");
    expect(afterTamper.rows[0].count).toBe(0);

    const second = await store.createSession(bundle(), { now: new Date(nowMs) });
    const wrongSecretStore = new SessionStore({
      pool: store.pool,
      secret: "a-different-fictional-session-key-32-chars",
      now: () => new Date(nowMs),
    });
    await expect(wrongSecretStore.getSession(second.id, { now: new Date(nowMs) })).resolves.toBeNull();
    const afterRotatedKey = await admin.query("SELECT count(*)::int AS count FROM web.sessions");
    expect(afterRotatedKey.rows[0].count).toBe(0);
  });

  it("enforces idle and absolute expiry and purges expired rows", async () => {
    const idle = await store.createSession(bundle(), { now: new Date(nowMs), idleTtlMs: 1000 });
    nowMs += 500;
    expect((await store.getSession(idle.id, { now: new Date(nowMs) }))?.bundle.subject).toBe(
      "fictional-foundation-user",
    );
    nowMs += 1600;
    await expect(store.getSession(idle.id, { now: new Date(nowMs) })).resolves.toBeNull();
    const idleRows = await admin.query("SELECT count(*)::int AS count FROM web.sessions");
    expect(idleRows.rows[0].count).toBe(0);

    nowMs = start;
    const absolute = await store.createSession(bundle(), {
      now: new Date(nowMs),
      idleTtlMs: 10_000,
      absoluteTtlMs: 3000,
    });
    nowMs += 1500;
    expect((await store.getSession(absolute.id, { now: new Date(nowMs) }))?.bundle.subject).toBe(
      "fictional-foundation-user",
    );
    nowMs = start + 3001;
    await expect(store.getSession(absolute.id, { now: new Date(nowMs) })).resolves.toBeNull();

    const expired = await store.createSession(bundle(), { now: new Date(nowMs), idleTtlMs: 100 });
    nowMs += 200;
    const purged = await store.purgeExpired(new Date(nowMs));
    expect(purged.sessions).toBeGreaterThanOrEqual(1);
    const rows = await admin.query("SELECT count(*)::int AS count FROM web.sessions WHERE id_hash = $1", [
      hashOpaque(expired.id),
    ]);
    expect(rows.rows[0].count).toBe(0);
  });

  it("rotates session identifiers and invalidates the previous identifier", async () => {
    const original = await store.createSession(bundle(), { now: new Date(nowMs) });
    const rotated = await store.rotateSession(original.id, bundle({ accessToken: "rotated-token" }), {
      now: new Date(nowMs),
    });
    expect(rotated.id).not.toBe(original.id);
    await expect(store.getSession(original.id, { now: new Date(nowMs) })).resolves.toBeNull();
    expect((await store.getSession(rotated.id, { now: new Date(nowMs) }))?.bundle.accessToken).toBe(
      "rotated-token",
    );
    await expect(store.deleteSession(rotated.id)).resolves.toBe(true);
    await expect(store.getSession(rotated.id, { now: new Date(nowMs) })).resolves.toBeNull();
  });

  it("keeps auth transactions encrypted, browser-bound, single-use and expiring", async () => {
    const state = randomToken(32);
    const browserToken = randomToken(32);
    await store.createAuthTransaction(
      {
        state,
        browserToken,
        nonce: "fictional-nonce-marker",
        codeVerifier: "fictional-verifier-marker",
        returnTo: "/account",
      },
      { now: new Date(nowMs), ttlMs: 1000 },
    );
    const raw = await admin.query("SELECT payload FROM web.auth_transactions");
    expect(raw.rows[0].payload).not.toContain("fictional-nonce-marker");
    expect(raw.rows[0].payload).not.toContain("fictional-verifier-marker");

    await expect(
      store.consumeAuthTransaction(state, browserToken, { now: new Date(nowMs) }),
    ).resolves.toEqual({
      nonce: "fictional-nonce-marker",
      codeVerifier: "fictional-verifier-marker",
      returnTo: "/account",
    });
    await expect(
      store.consumeAuthTransaction(state, browserToken, { now: new Date(nowMs) }),
    ).resolves.toBeNull();

    const secondState = randomToken(32);
    await store.createAuthTransaction(
      {
        state: secondState,
        browserToken,
        nonce: "nonce",
        codeVerifier: "verifier",
        returnTo: "/account",
      },
      { now: new Date(nowMs), ttlMs: 1000 },
    );
    await expect(
      store.consumeAuthTransaction(secondState, randomToken(32), { now: new Date(nowMs) }),
    ).resolves.toBeNull();
    await expect(
      store.consumeAuthTransaction(secondState, browserToken, { now: new Date(nowMs) }),
    ).resolves.toBeNull();

    const thirdState = randomToken(32);
    await store.createAuthTransaction(
      {
        state: thirdState,
        browserToken,
        nonce: "nonce",
        codeVerifier: "verifier",
        returnTo: "/account",
      },
      { now: new Date(nowMs), ttlMs: 100 },
    );
    nowMs += 101;
    await expect(
      store.consumeAuthTransaction(thirdState, browserToken, { now: new Date(nowMs) }),
    ).resolves.toBeNull();
    await expect(store.purgeExpired(new Date(nowMs))).resolves.toMatchObject({ transactions: 1 });
  });

  it("serialises concurrent refresh across callers using a row lock", async () => {
    const created = await store.createSession(
      bundle({ accessToken: "expired-access-token", accessTokenExpiresAt: nowMs + 100 }),
      { now: new Date(nowMs) },
    );
    nowMs += 500;
    let refreshCalls = 0;

    const refresh = async () => {
      const locked = await store.withLockedSession(
        created.id,
        async (session) => {
          if (session.bundle.accessTokenExpiresAt > nowMs) {
            await session.touch();
            return "unchanged";
          }
          refreshCalls += 1;
          await new Promise((resolve) => setTimeout(resolve, 100));
          await session.save({
            ...session.bundle,
            accessToken: "refreshed-access-token",
            refreshToken: "refreshed-refresh-token",
            accessTokenExpiresAt: nowMs + 900_000,
          });
          return "refreshed";
        },
        { now: new Date(nowMs) },
      );
      return locked;
    };

    const results = await Promise.all([refresh(), refresh()]);
    expect(refreshCalls).toBe(1);
    expect(results.every((result) => result.found)).toBe(true);
    expect(results.map((result) => result.found && result.value).sort()).toEqual([
      "refreshed",
      "unchanged",
    ]);
    const final = await store.getSession(created.id, { now: new Date(nowMs) });
    expect(final?.bundle.accessToken).toBe("refreshed-access-token");
    expect(final?.bundle.refreshToken).toBe("refreshed-refresh-token");
  });

  it("supports rollback and reapplication of the session schema", async () => {
    const rollbackDatabase = "gym_one_sessions_rollback";
    const adminClient = new Client({ connectionString: postgres.adminUrl });
    await adminClient.connect();
    await adminClient.query(`CREATE DATABASE ${rollbackDatabase}`);
    await adminClient.end();

    const createSql = await readFile("db/session-store/001_create_sessions.sql", "utf8");
    const rollbackSql = await readFile("db/session-store/001_rollback.sql", "utf8");
    const rollbackUrl = new URL(postgres.adminUrl);
    rollbackUrl.pathname = `/${rollbackDatabase}`;
    const rollbackClient = new Client({ connectionString: rollbackUrl.toString() });
    await rollbackClient.connect();
    try {
      await rollbackClient.query(createSql);
      expect((await rollbackClient.query("SELECT to_regclass('web.sessions') AS table")).rows[0].table).toBe(
        "web.sessions",
      );
      await rollbackClient.query(rollbackSql);
      expect((await rollbackClient.query("SELECT to_regclass('web.sessions') AS table")).rows[0].table).toBeNull();
      await rollbackClient.query(createSql);
      expect((await rollbackClient.query("SELECT to_regclass('web.sessions') AS table")).rows[0].table).toBe(
        "web.sessions",
      );
    } finally {
      await rollbackClient.end();
    }
  });
});
