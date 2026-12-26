import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseServerEnv, type ServerEnv } from "@/config/env";
import { loadAccountState } from "@/server/account-session";
import {
  beginAuthorization,
  clearOidcConfigurationCacheForTests,
  exchangeAuthorizationCode,
  revokeAuthorizationToken,
} from "@/server/oidc";
import { startApiFixture } from "../fixtures/api-server.mjs";
import { startIdentityServer } from "../fixtures/identity-server.mjs";
import { startPostgresFixture } from "../fixtures/postgres.mjs";
import { SessionStore } from "@/server/session-store";

const secret = "fictional-integration-session-key-with-32-chars";
const accountId = "01a27100-0000-7000-8000-000000000001";

type IdentityFixture = {
  url: string;
  stats: { refreshRequests: number; tokenRequests: number; revocations: number };
  close: () => Promise<void>;
};
type ApiFixture = {
  url: string;
  stats: { accountRequests: number; authenticatedRequests: number };
  close: () => Promise<void>;
};
type PostgresFixture = {
  sessionsUrl: string;
  sessionsAdminUrl: string;
  stop: () => void;
};

let postgres: PostgresFixture;
let identity: IdentityFixture;
let api: ApiFixture;
let store: SessionStore;
let env: ServerEnv;

async function signInTokens() {
  const auth = await beginAuthorization(env);
  const response = await fetch(`${identity.url}/connect/authorize`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...Object.fromEntries(new URL(auth.url).searchParams),
      password: "fictional-local-password",
    }),
    redirect: "manual",
  });
  expect(response.status).toBe(302);
  const location = response.headers.get("location");
  if (!location) throw new Error("Fixture did not redirect with a code");
  return exchangeAuthorizationCode(env, new URL(location), {
    state: auth.state,
    nonce: auth.nonce,
    codeVerifier: auth.codeVerifier,
  });
}

beforeAll(async () => {
  postgres = await startPostgresFixture();
  identity = await startIdentityServer({
    port: 0,
    clientId: "gym-web",
    clientSecret: "fictional-integration-oidc-secret",
    redirectUri: "http://localhost:3000/oidc/callback",
    postLogoutRedirectUri: "http://localhost:3000/signed-out",
  });
  api = await startApiFixture({
    port: 0,
    issuer: identity.url,
    jwksUrl: `${identity.url}/jwks`,
    accountId,
  });
  env = parseServerEnv({
    API_ORIGIN: api.url,
    OIDC_ISSUER: identity.url,
    OIDC_CLIENT_ID: "gym-web",
    OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
    OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
    OIDC_CLIENT_SECRET: "fictional-integration-oidc-secret",
    SESSION_KEY: secret,
    SESSION_DATABASE_URL: postgres.sessionsUrl,
    WEB_PREVIEW_MODE: "false",
  });
  store = new SessionStore({ connectionString: postgres.sessionsUrl, secret });
  process.env.API_ORIGIN = env.API_ORIGIN;
  process.env.OIDC_ISSUER = env.OIDC_ISSUER;
  process.env.OIDC_CLIENT_ID = env.OIDC_CLIENT_ID;
  process.env.OIDC_REDIRECT_URI = env.OIDC_REDIRECT_URI;
  process.env.OIDC_POST_LOGOUT_REDIRECT_URI = env.OIDC_POST_LOGOUT_REDIRECT_URI;
  process.env.OIDC_CLIENT_SECRET = env.OIDC_CLIENT_SECRET;
  process.env.SESSION_KEY = env.SESSION_KEY;
  process.env.SESSION_DATABASE_URL = env.SESSION_DATABASE_URL;
  process.env.WEB_PREVIEW_MODE = "false";
});

afterAll(async () => {
  clearOidcConfigurationCacheForTests();
  delete process.env.API_ORIGIN;
  delete process.env.OIDC_ISSUER;
  delete process.env.OIDC_CLIENT_ID;
  delete process.env.OIDC_REDIRECT_URI;
  delete process.env.OIDC_POST_LOGOUT_REDIRECT_URI;
  delete process.env.OIDC_CLIENT_SECRET;
  delete process.env.SESSION_KEY;
  delete process.env.SESSION_DATABASE_URL;
  delete process.env.WEB_PREVIEW_MODE;
  await store?.close().catch(() => undefined);
  await api?.close().catch(() => undefined);
  await identity?.close().catch(() => undefined);
  postgres?.stop();
});

describe("account session integration", () => {
  it("serialises concurrent access-token refresh, calls the API with the new token and persists the rotated refresh token", async () => {
    const tokens = await signInTokens();
    const csrfToken = "fictional-csrf-token-with-at-least-32-characters";
    const created = await store.createSession(
      {
        issuer: tokens.issuer,
        subject: tokens.subject,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        idToken: tokens.idToken,
        accessTokenExpiresAt: Date.now() - 1000,
        csrfToken,
      },
      { now: new Date() },
    );
    const refreshBefore = identity.stats.refreshRequests;
    const authenticatedBefore = api.stats.authenticatedRequests;

    const states = await Promise.all([
      loadAccountState({ sessionId: created.id, env, store }),
      loadAccountState({ sessionId: created.id, env, store }),
    ]);

    for (const state of states) {
      expect(state).toEqual({ kind: "signed-in", accountId, csrfToken });
    }
    expect(identity.stats.refreshRequests - refreshBefore).toBe(1);
    expect(api.stats.authenticatedRequests - authenticatedBefore).toBe(2);

    const stored = await store.getSession(created.id, { touch: false });
    expect(stored?.bundle.accessToken).not.toBe(tokens.accessToken);
    expect(stored?.bundle.refreshToken).not.toBe(tokens.refreshToken);
    expect(stored?.bundle.csrfToken).toBe(csrfToken);
  });

  it("closes a rejected refresh session without making an authenticated API call", async () => {
    const tokens = await signInTokens();
    const created = await store.createSession(
      {
        issuer: tokens.issuer,
        subject: tokens.subject,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        idToken: tokens.idToken,
        accessTokenExpiresAt: Date.now() - 1000,
        csrfToken: "fictional-csrf-token-with-at-least-32-characters",
      },
      { now: new Date() },
    );
    expect(await revokeAuthorizationToken(env, tokens.refreshToken)).toBe(true);
    const accountRequestsBefore = api.stats.accountRequests;

    await expect(loadAccountState({ sessionId: created.id, env, store })).resolves.toEqual({
      kind: "redirect-sign-in",
      reason: "session-refresh-rejected",
    });
    expect(api.stats.accountRequests).toBe(accountRequestsBefore);
    await expect(store.getSession(created.id, { touch: false })).resolves.toBeNull();
  });
});
