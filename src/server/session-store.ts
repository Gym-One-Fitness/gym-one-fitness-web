import "server-only";

import { Pool, type PoolClient } from "pg";

import {
  decryptPrivatePayload,
  encryptPrivatePayload,
  hashOpaque,
  parseAuthTransactionPayload,
  parseSessionBundle,
  randomToken,
  safeEqualText,
  type AuthTransactionPayload,
  type SessionBundle,
} from "./session-crypto";

export const SESSION_IDLE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const AUTH_TRANSACTION_TTL_MS = 10 * 60 * 1000;

type DateValue = Date | string;

type SessionRow = {
  payload: string;
  created_at: DateValue;
  last_seen_at: DateValue;
  idle_expires_at: DateValue;
  absolute_expires_at: DateValue;
};

type AuthTransactionRow = {
  browser_token_hash: string;
  payload: string;
};

export type SessionStoreOptions = {
  connectionString?: string;
  pool?: Pool;
  secret: string;
  idleTtlMs?: number;
  absoluteTtlMs?: number;
  transactionTtlMs?: number;
  now?: () => Date;
};

export type StoredSession = {
  bundle: SessionBundle;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
};

export type LockedSessionContext = StoredSession & {
  save: (bundle: SessionBundle) => Promise<void>;
  touch: () => Promise<void>;
};

function toDate(value: DateValue) {
  return value instanceof Date ? value : new Date(value);
}

export class SessionStore {
  readonly pool: Pool;
  private readonly ownsPool: boolean;
  private readonly secret: string;
  private readonly idleTtlMs: number;
  private readonly absoluteTtlMs: number;
  private readonly transactionTtlMs: number;
  private readonly now: () => Date;

  constructor(options: SessionStoreOptions) {
    if (!options.pool && !options.connectionString) {
      throw new Error("A session database connection string or pool is required.");
    }
    this.pool =
      options.pool ??
      new Pool({
        connectionString: options.connectionString,
        max: 5,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 5_000,
      });
    this.ownsPool = !options.pool;
    if (this.ownsPool) {
      this.pool.on("error", () => {
        // An idle client may lose its connection when PostgreSQL restarts or a
        // runtime outage occurs. The next query opens a fresh connection.
      });
    }
    this.secret = options.secret;
    this.idleTtlMs = options.idleTtlMs ?? SESSION_IDLE_TTL_MS;
    this.absoluteTtlMs = options.absoluteTtlMs ?? SESSION_ABSOLUTE_TTL_MS;
    this.transactionTtlMs = options.transactionTtlMs ?? AUTH_TRANSACTION_TTL_MS;
    this.now = options.now ?? (() => new Date());
  }

  async close() {
    if (this.ownsPool) {
      await this.pool.end();
    }
  }

  async createSession(
    bundle: SessionBundle,
    options: { now?: Date; idleTtlMs?: number; absoluteTtlMs?: number } = {},
  ) {
    const parsed = parseSessionBundle(bundle);
    const now = options.now ?? this.now();
    const absoluteExpiresAt = new Date(
      now.getTime() + (options.absoluteTtlMs ?? this.absoluteTtlMs),
    );
    const idleExpiresAt = new Date(
      Math.min(
        now.getTime() + (options.idleTtlMs ?? this.idleTtlMs),
        absoluteExpiresAt.getTime(),
      ),
    );
    const id = randomToken(32);
    const encrypted = await encryptPrivatePayload(parsed, this.secret);

    await this.pool.query(
      `INSERT INTO web.sessions
        (id_hash, payload, created_at, last_seen_at, idle_expires_at, absolute_expires_at)
       VALUES ($1, $2, $3, $3, $4, $5)`,
      [hashOpaque(id), encrypted, now, idleExpiresAt, absoluteExpiresAt],
    );
    await this.purgeExpired(now);

    return { id, idleExpiresAt, absoluteExpiresAt };
  }

  async rotateSession(
    oldId: string | null | undefined,
    bundle: SessionBundle,
    options: { now?: Date; idleTtlMs?: number; absoluteTtlMs?: number } = {},
  ) {
    const parsed = parseSessionBundle(bundle);
    const now = options.now ?? this.now();
    const absoluteExpiresAt = new Date(
      now.getTime() + (options.absoluteTtlMs ?? this.absoluteTtlMs),
    );
    const idleExpiresAt = new Date(
      Math.min(
        now.getTime() + (options.idleTtlMs ?? this.idleTtlMs),
        absoluteExpiresAt.getTime(),
      ),
    );
    const id = randomToken(32);
    const encrypted = await encryptPrivatePayload(parsed, this.secret);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (oldId) {
        await client.query("DELETE FROM web.sessions WHERE id_hash = $1", [hashOpaque(oldId)]);
      }
      await client.query(
        `INSERT INTO web.sessions
          (id_hash, payload, created_at, last_seen_at, idle_expires_at, absolute_expires_at)
         VALUES ($1, $2, $3, $3, $4, $5)`,
        [hashOpaque(id), encrypted, now, idleExpiresAt, absoluteExpiresAt],
      );
      await client.query(
        "DELETE FROM web.sessions WHERE absolute_expires_at <= $1 OR idle_expires_at <= $1",
        [now],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    return { id, idleExpiresAt, absoluteExpiresAt };
  }

  async getSession(rawId: string, options: { now?: Date; touch?: boolean } = {}): Promise<StoredSession | null> {
    if (!rawId) return null;
    const now = options.now ?? this.now();
    const result = await this.pool.query<SessionRow>(
      `SELECT payload, created_at, last_seen_at, idle_expires_at, absolute_expires_at
       FROM web.sessions WHERE id_hash = $1`,
      [hashOpaque(rawId)],
    );
    const row = result.rows[0];
    if (!row) return null;

    const absoluteExpiresAt = toDate(row.absolute_expires_at);
    const idleExpiresAt = toDate(row.idle_expires_at);
    if (absoluteExpiresAt.getTime() <= now.getTime() || idleExpiresAt.getTime() <= now.getTime()) {
      await this.deleteSession(rawId);
      return null;
    }

    let bundle: SessionBundle;
    try {
      bundle = parseSessionBundle(await decryptPrivatePayload(row.payload, this.secret));
    } catch {
      await this.deleteSession(rawId);
      return null;
    }

    if (options.touch === false) {
      return { bundle, idleExpiresAt, absoluteExpiresAt };
    }

    const nextIdleExpiresAt = new Date(
      Math.min(now.getTime() + this.idleTtlMs, absoluteExpiresAt.getTime()),
    );
    await this.pool.query(
      `UPDATE web.sessions SET last_seen_at = $2, idle_expires_at = $3 WHERE id_hash = $1`,
      [hashOpaque(rawId), now, nextIdleExpiresAt],
    );
    return { bundle, idleExpiresAt: nextIdleExpiresAt, absoluteExpiresAt };
  }

  async deleteSession(rawId: string): Promise<boolean> {
    const result = await this.pool.query("DELETE FROM web.sessions WHERE id_hash = $1", [
      hashOpaque(rawId),
    ]);
    return Boolean(result.rowCount);
  }

  async withLockedSession<T>(
    rawId: string,
    handler: (session: LockedSessionContext) => Promise<T>,
    options: { now?: Date } = {},
  ): Promise<{ found: false } | { found: true; value: T }> {
    const client = await this.pool.connect();
    const now = options.now ?? this.now();
    try {
      await client.query("BEGIN");
      const result = await client.query<SessionRow>(
        `SELECT payload, created_at, last_seen_at, idle_expires_at, absolute_expires_at
         FROM web.sessions WHERE id_hash = $1 FOR UPDATE`,
        [hashOpaque(rawId)],
      );
      const row = result.rows[0];
      if (!row) {
        await client.query("COMMIT");
        return { found: false };
      }

      const absoluteExpiresAt = toDate(row.absolute_expires_at);
      const idleExpiresAt = toDate(row.idle_expires_at);
      if (absoluteExpiresAt.getTime() <= now.getTime() || idleExpiresAt.getTime() <= now.getTime()) {
        await client.query("DELETE FROM web.sessions WHERE id_hash = $1", [hashOpaque(rawId)]);
        await client.query("COMMIT");
        return { found: false };
      }

      let bundle: SessionBundle;
      try {
        bundle = parseSessionBundle(await decryptPrivatePayload(row.payload, this.secret));
      } catch {
        await client.query("DELETE FROM web.sessions WHERE id_hash = $1", [hashOpaque(rawId)]);
        await client.query("COMMIT");
        return { found: false };
      }

      const nextIdle = () =>
        new Date(Math.min(now.getTime() + this.idleTtlMs, absoluteExpiresAt.getTime()));

      const touch = async () => {
        await client.query(
          `UPDATE web.sessions SET last_seen_at = $2, idle_expires_at = $3 WHERE id_hash = $1`,
          [hashOpaque(rawId), now, nextIdle()],
        );
      };

      const save = async (nextBundle: SessionBundle) => {
        const validated = parseSessionBundle(nextBundle);
        const encrypted = await encryptPrivatePayload(validated, this.secret);
        await client.query(
          `UPDATE web.sessions
           SET payload = $2, last_seen_at = $3, idle_expires_at = $4
           WHERE id_hash = $1`,
          [hashOpaque(rawId), encrypted, now, nextIdle()],
        );
      };

      const value = await handler({
        bundle,
        idleExpiresAt,
        absoluteExpiresAt,
        save,
        touch,
      });
      await client.query("COMMIT");
      return { found: true, value };
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async createAuthTransaction(
    input: {
      state: string;
      browserToken: string;
      nonce: string;
      codeVerifier: string;
      returnTo: string;
    },
    options: { now?: Date; ttlMs?: number } = {},
  ) {
    const now = options.now ?? this.now();
    const expiresAt = new Date(now.getTime() + (options.ttlMs ?? this.transactionTtlMs));
    const payload = parseAuthTransactionPayload({
      nonce: input.nonce,
      codeVerifier: input.codeVerifier,
      returnTo: input.returnTo,
    });
    const encrypted = await encryptPrivatePayload(payload, this.secret);

    await this.pool.query("DELETE FROM web.auth_transactions WHERE expires_at <= $1", [now]);
    await this.pool.query(
      `INSERT INTO web.auth_transactions
        (state_hash, browser_token_hash, payload, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        hashOpaque(input.state),
        hashOpaque(input.browserToken),
        encrypted,
        now,
        expiresAt,
      ],
    );
    return { expiresAt };
  }

  async consumeAuthTransaction(
    state: string,
    browserToken: string | undefined,
    options: { now?: Date } = {},
  ): Promise<AuthTransactionPayload | null> {
    if (!state || !browserToken) return null;
    const now = options.now ?? this.now();
    const result = await this.pool.query<AuthTransactionRow>(
      `DELETE FROM web.auth_transactions
       WHERE state_hash = $1 AND expires_at > $2
       RETURNING browser_token_hash, payload`,
      [hashOpaque(state), now],
    );
    const row = result.rows[0];
    if (!row) return null;
    if (!safeEqualText(row.browser_token_hash, hashOpaque(browserToken))) return null;
    try {
      return parseAuthTransactionPayload(await decryptPrivatePayload(row.payload, this.secret));
    } catch {
      return null;
    }
  }

  async purgeExpired(now: Date = this.now()) {
    const sessions = await this.pool.query(
      "DELETE FROM web.sessions WHERE absolute_expires_at <= $1 OR idle_expires_at <= $1",
      [now],
    );
    const transactions = await this.pool.query(
      "DELETE FROM web.auth_transactions WHERE expires_at <= $1",
      [now],
    );
    return {
      sessions: sessions.rowCount ?? 0,
      transactions: transactions.rowCount ?? 0,
    };
  }
}

export type { PoolClient };
