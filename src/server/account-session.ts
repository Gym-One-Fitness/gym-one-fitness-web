import "server-only";

import type { ServerEnv } from "@/config/env";
import { readCurrentAccount } from "./account-client";
import {
  OidcRefreshRejectedError,
  OidcUnavailableError,
  refreshAuthorizationTokens,
} from "./oidc";
import type { SessionBundle } from "./session-crypto";
import type { SessionStore } from "./session-store";

const REFRESH_SKEW_MS = 30_000;

export type AccountState =
  | { kind: "signed-in"; accountId: string; csrfToken: string }
  | { kind: "denied"; traceId?: string; csrfToken: string }
  | { kind: "unavailable"; csrfToken?: string }
  | {
      kind: "redirect-sign-in";
      reason: "session-invalid" | "session-refresh-rejected" | "store-unavailable";
    };

export type PortalAccessState =
  | { kind: "denied"; csrfToken: string }
  | {
      kind: "redirect-sign-in";
      reason: "session-invalid" | "store-unavailable";
    };

type LoadOptions = {
  sessionId: string;
  env: ServerEnv;
  store: SessionStore;
  now?: () => number;
};

export async function loadPortalAccessState({
  sessionId,
  store,
}: LoadOptions): Promise<PortalAccessState> {
  let stored;
  try {
    stored = await store.getSession(sessionId);
  } catch {
    return { kind: "redirect-sign-in", reason: "store-unavailable" };
  }
  if (!stored) {
    return { kind: "redirect-sign-in", reason: "session-invalid" };
  }
  return { kind: "denied", csrfToken: stored.bundle.csrfToken };
}

export async function loadAccountState({
  sessionId,
  env,
  store,
  now = Date.now,
}: LoadOptions): Promise<AccountState> {
  let stored;
  try {
    stored = await store.getSession(sessionId);
  } catch {
    return { kind: "redirect-sign-in", reason: "store-unavailable" };
  }
  if (!stored) {
    return { kind: "redirect-sign-in", reason: "session-invalid" };
  }

  let bundle = stored.bundle;
  const needsRefresh = (current: SessionBundle) =>
    now() >= current.accessTokenExpiresAt - REFRESH_SKEW_MS;

  if (needsRefresh(bundle)) {
    if (!bundle.refreshToken) {
      await store.deleteSession(sessionId).catch(() => undefined);
      return { kind: "redirect-sign-in", reason: "session-invalid" };
    }

    try {
      const locked = await store.withLockedSession(sessionId, async (current) => {
        if (!needsRefresh(current.bundle)) {
          await current.touch();
          return current.bundle;
        }
        if (!current.bundle.refreshToken) {
          throw new OidcRefreshRejectedError();
        }
        const refreshed = await refreshAuthorizationTokens(env, {
          refreshToken: current.bundle.refreshToken,
          issuer: current.bundle.issuer,
          subject: current.bundle.subject,
          idToken: current.bundle.idToken,
        });
        const nextBundle: SessionBundle = {
          issuer: refreshed.issuer,
          subject: refreshed.subject,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          idToken: refreshed.idToken,
          accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
          csrfToken: current.bundle.csrfToken,
        };
        await current.save(nextBundle);
        return nextBundle;
      });
      if (!locked.found) {
        return { kind: "redirect-sign-in", reason: "session-invalid" };
      }
      bundle = locked.value;
    } catch (error) {
      if (error instanceof OidcRefreshRejectedError) {
        await store.deleteSession(sessionId).catch(() => undefined);
        return { kind: "redirect-sign-in", reason: "session-refresh-rejected" };
      }
      if (error instanceof OidcUnavailableError) {
        return { kind: "unavailable", csrfToken: bundle.csrfToken };
      }
      return { kind: "unavailable", csrfToken: bundle.csrfToken };
    }
  }

  const account = await readCurrentAccount(bundle.accessToken);
  if (account.kind === "signed-in") {
    return { kind: "signed-in", accountId: account.accountId, csrfToken: bundle.csrfToken };
  }
  if (account.kind === "denied") {
    return { kind: "denied", traceId: account.traceId, csrfToken: bundle.csrfToken };
  }
  if (account.kind === "sign-in-required") {
    await store.deleteSession(sessionId).catch(() => undefined);
    return { kind: "redirect-sign-in", reason: "session-invalid" };
  }
  return { kind: "unavailable", csrfToken: bundle.csrfToken };
}
