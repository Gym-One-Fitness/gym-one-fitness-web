# Web session store

`gym_one_sessions` is owned by the web application. It stores encrypted OIDC session material in `web.sessions` and encrypted, single-use OIDC authorisation transactions in `web.auth_transactions`. The database never stores raw cookie identifiers, tokens, PKCE verifiers or nonces in plaintext.

## Migration

Apply `001_create_sessions.sql` with a temporary migration connection, not the runtime role:

```sh
SESSION_MIGRATION_DATABASE_URL="postgresql://..." npm run db:session:apply
```

Roll back with `npm run db:session:rollback` using the same temporary connection. The rollback removes the `web` schema and all session and transaction rows; it is destructive and requires owner approval.

The migration does not grant runtime access. The database operator grants the web runtime role only usage on schema `web` and `SELECT, INSERT, UPDATE, DELETE` on its tables:

```sql
GRANT USAGE ON SCHEMA web TO gym_web;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA web TO gym_web;
ALTER DEFAULT PRIVILEGES IN SCHEMA web GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gym_web;
```

Do not grant schema ownership, DDL, `CONNECT` on other databases or access to identity/business tables. API #11 provisions the hosted database and web-only role; local fixtures create the same shape in a disposable container.

## Encryption and expiry

- `SESSION_KEY` encrypts session and transaction payloads with AES-256-GCM through `jose`; the key is derived outside PostgreSQL and never stored in the database.
- Session rows hold SHA-256 hashes of the opaque cookie ID, encrypted tokens and expiry metadata. Cookie IDs are random 256-bit values.
- Customer sessions have a 30-day inactivity limit and a 90-day absolute limit. Expired rows are rejected and purged on access and on each session create/rotate.
- Refresh is serialised per session using a PostgreSQL row lock. Replay rejection comes from the identity service's rotating refresh tokens.
- Auth transactions are single-use, expire after 10 minutes and are bound to a hashed transaction cookie value.
- A refresh holds a PostgreSQL connection and the session row lock during the identity provider request (bounded by the client timeout). If logout cannot reach the database or delete the row, the web app clears local cookies and reports the unconfirmed step, but a separately copied cookie can still resolve to the surviving row until expiry or operator removal.
