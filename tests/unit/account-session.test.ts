import { beforeEach, describe, expect, it, vi } from "vitest";

const readCurrentAccount = vi.hoisted(() => vi.fn());
const refreshAuthorizationTokens = vi.hoisted(() => vi.fn());

vi.mock("@/server/account-client", () => ({ readCurrentAccount }));
vi.mock("@/server/oidc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/oidc")>();
  return { ...actual, refreshAuthorizationTokens };
});

import { parseServerEnv } from "@/config/env";
import { loadAccountState, loadPortalAccessState } from "@/server/account-session";
import { OidcRefreshRejectedError, OidcUnavailableError } from "@/server/oidc";
import type { SessionBundle } from "@/server/session-crypto";
import type { SessionStore, StoredSession } from "@/server/session-store";

const env = parseServerEnv({
  API_ORIGIN: "http://localhost:5100",
  OIDC_ISSUER: "http://localhost:5101",
  OIDC_CLIENT_ID: "gym-web",
  OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
  OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
  OIDC_CLIENT_SECRET: "fictional-secret",
  SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
  SESSION_DATABASE_URL: "postgresql://gym_web:fictional@localhost:55432/gym_one_sessions",
  WEB_PREVIEW_MODE: "false",
});

const csrfToken = "fictional-csrf-token-with-at-least-32-characters";
const accountId = "01a27100-0000-7000-8000-000000000001";

function makeBundle(overrides: Partial<SessionBundle> = {}): SessionBundle {
  return {
    issuer: "http://localhost:5101",
    subject: "fictional-foundation-user",
    accessToken: "fictional-access-token",
    refreshToken: "fictional-refresh-token",
    idToken: "fictional-id-token",
    accessTokenExpiresAt: Date.now() + 900_000,
    csrfToken,
    ...overrides,
  };
}

function stored(bundle = makeBundle()): StoredSession {
  return { bundle, idleExpiresAt: new Date(Date.now() + 1000), absoluteExpiresAt: new Date(Date.now() + 5000) };
}

function makeStore(overrides: Partial<SessionStore> = {}) {
  const store = {
    getSession: vi.fn().mockResolvedValue(stored()),
    deleteSession: vi.fn().mockResolvedValue(true),
    withLockedSession: vi.fn(),
    ...overrides,
  };
  return store as unknown as SessionStore & {
    getSession: ReturnType<typeof vi.fn>;
    deleteSession: ReturnType<typeof vi.fn>;
    withLockedSession: ReturnType<typeof vi.fn>;
  };
}

beforeEach(() => {
  readCurrentAccount.mockReset();
  refreshAuthorizationTokens.mockReset();
});

describe("account session state", () => {
  it("maps missing, throwing and expired sessions safely", async () => {
    await expect(
      loadAccountState({ sessionId: "id", env, store: makeStore({ getSession: vi.fn().mockResolvedValue(null) }) }),
    ).resolves.toEqual({ kind: "redirect-sign-in", reason: "session-invalid" });

    await expect(
      loadAccountState({
        sessionId: "id",
        env,
        store: makeStore({ getSession: vi.fn().mockRejectedValue(new Error("database unavailable")) }),
      }),
    ).resolves.toEqual({ kind: "redirect-sign-in", reason: "store-unavailable" });
  });

  it("returns signed-in, denied and retry states without exposing private data", async () => {
    readCurrentAccount.mockResolvedValueOnce({ kind: "signed-in", accountId });
    await expect(
      loadAccountState({ sessionId: "id", env, store: makeStore() }),
    ).resolves.toEqual({ kind: "signed-in", accountId, csrfToken });

    readCurrentAccount.mockResolvedValueOnce({ kind: "denied", traceId: "fictional-trace" });
    await expect(
      loadAccountState({ sessionId: "id", env, store: makeStore() }),
    ).resolves.toEqual({ kind: "denied", traceId: "fictional-trace", csrfToken });

    readCurrentAccount.mockResolvedValueOnce({ kind: "unavailable" });
    await expect(
      loadAccountState({ sessionId: "id", env, store: makeStore() }),
    ).resolves.toEqual({ kind: "unavailable", csrfToken });
  });

  it("refreshes an expired access token once through the locked session and saves it", async () => {
    const expired = makeBundle({ accessTokenExpiresAt: Date.now() - 1000 });
    const refreshedBundle = makeBundle({ accessToken: "new-access-token", refreshToken: "new-refresh-token", accessTokenExpiresAt: Date.now() + 900_000 });
    const save = vi.fn();
    const touch = vi.fn();
    const store = makeStore({
      getSession: vi.fn().mockResolvedValue(stored(expired)),
      withLockedSession: vi.fn(async (_id, handler) => {
        const value = await handler({
          bundle: expired,
          idleExpiresAt: new Date(Date.now() + 1000),
          absoluteExpiresAt: new Date(Date.now() + 5000),
          save,
          touch,
        });
        return { found: true, value };
      }),
    });
    refreshAuthorizationTokens.mockResolvedValue({
      issuer: env.OIDC_ISSUER,
      subject: "fictional-foundation-user",
      accessToken: "new-access-token",
      refreshToken: "new-refresh-token",
      idToken: "fictional-id-token",
      accessTokenExpiresAt: refreshedBundle.accessTokenExpiresAt,
    });
    readCurrentAccount.mockResolvedValue({ kind: "signed-in", accountId });

    await expect(loadAccountState({ sessionId: "session-id", env, store })).resolves.toEqual({
      kind: "signed-in",
      accountId,
      csrfToken,
    });
    expect(refreshAuthorizationTokens).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "new-access-token", csrfToken }),
    );
    expect(readCurrentAccount).toHaveBeenCalledWith("new-access-token");
  });

  it("deletes a rejected refresh session and reports retry for an unreachable identity", async () => {
    const expired = makeBundle({ accessTokenExpiresAt: Date.now() - 1000 });
    const store = makeStore({
      getSession: vi.fn().mockResolvedValue(stored(expired)),
      withLockedSession: vi.fn().mockRejectedValue(new OidcRefreshRejectedError()),
    });
    await expect(
      loadAccountState({ sessionId: "session-id", env, store }),
    ).resolves.toEqual({ kind: "redirect-sign-in", reason: "session-refresh-rejected" });
    expect(store.deleteSession).toHaveBeenCalledWith("session-id");

    const storeUnavailable = makeStore({
      getSession: vi.fn().mockResolvedValue(stored(expired)),
      withLockedSession: vi.fn().mockRejectedValue(new OidcUnavailableError()),
    });
    await expect(
      loadAccountState({ sessionId: "session-id", env, store: storeUnavailable }),
    ).resolves.toEqual({ kind: "unavailable", csrfToken });
    expect(readCurrentAccount).not.toHaveBeenCalled();
  });

  it("never calls the API for protected placeholder portals and returns denial for a valid session", async () => {
    const store = makeStore();
    await expect(
      loadPortalAccessState({ sessionId: "id", env, store }),
    ).resolves.toEqual({ kind: "denied", csrfToken });
    expect(readCurrentAccount).not.toHaveBeenCalled();

    await expect(
      loadPortalAccessState({ sessionId: "id", env, store: makeStore({ getSession: vi.fn().mockResolvedValue(null) }) }),
    ).resolves.toEqual({ kind: "redirect-sign-in", reason: "session-invalid" });
  });
});
