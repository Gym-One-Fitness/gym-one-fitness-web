import "server-only";

import * as oidc from "openid-client";

import type { ServerEnv } from "@/config/env";
import { randomToken } from "./session-crypto";

export class OidcRefreshRejectedError extends Error {
  constructor() {
    super("The sign-in session is no longer valid.");
    this.name = "OidcRefreshRejectedError";
  }
}

export class OidcUnavailableError extends Error {
  constructor() {
    super("The identity service could not be reached.");
    this.name = "OidcUnavailableError";
  }
}

const configurations = new Map<string, Promise<oidc.Configuration>>();

function configurationKey(env: ServerEnv) {
  return `${env.OIDC_ISSUER}|${env.OIDC_CLIENT_ID}|${env.OIDC_REDIRECT_URI}|${env.OIDC_CLIENT_SECRET}`;
}

export function clearOidcConfigurationCacheForTests() {
  configurations.clear();
}

export function getOidcConfiguration(env: ServerEnv): Promise<oidc.Configuration> {
  const key = configurationKey(env);
  const existing = configurations.get(key);
  if (existing) return existing;

  const issuer = new URL(env.OIDC_ISSUER);
  const isInsecureLoopback =
    issuer.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(issuer.hostname);
  const pending = oidc.discovery(
    issuer,
    env.OIDC_CLIENT_ID,
    { redirect_uris: [env.OIDC_REDIRECT_URI] },
    oidc.ClientSecretBasic(env.OIDC_CLIENT_SECRET),
    {
      timeout: 10,
      execute: isInsecureLoopback ? [oidc.allowInsecureRequests] : [],
    },
  );
  configurations.set(key, pending);
  pending.catch(() => configurations.delete(key));
  return pending;
}

export async function beginAuthorization(env: ServerEnv) {
  const config = await getOidcConfiguration(env);
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: env.OIDC_REDIRECT_URI,
    response_type: "code",
    scope: "openid gym.api offline_access",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  return {
    url,
    state,
    nonce,
    codeVerifier,
    browserToken: randomToken(32),
  };
}

export async function exchangeAuthorizationCode(
  env: ServerEnv,
  callbackUrl: URL,
  input: { state: string; nonce: string; codeVerifier: string },
) {
  const config = await getOidcConfiguration(env);
  const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
    pkceCodeVerifier: input.codeVerifier,
    expectedState: input.state,
    expectedNonce: input.nonce,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (!claims || typeof claims.sub !== "string" || !claims.sub || !tokens.access_token || !tokens.refresh_token) {
    throw new Error("The identity response did not contain the required verified tokens.");
  }

  const expiresIn = tokens.expiresIn() ?? 900;
  return {
    issuer: env.OIDC_ISSUER,
    subject: claims.sub,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    idToken: tokens.id_token,
    accessTokenExpiresAt: Date.now() + Math.max(0, expiresIn) * 1000,
  };
}

function isInvalidGrant(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as {
    error?: unknown;
    code?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  if (candidate.error === "invalid_grant") return true;
  if (typeof candidate.message === "string" && candidate.message.includes("invalid_grant")) {
    return true;
  }
  if (candidate.cause && candidate.cause !== error) {
    return isInvalidGrant(candidate.cause);
  }
  return false;
}

export async function refreshAuthorizationTokens(
  env: ServerEnv,
  input: { refreshToken: string; issuer: string; subject: string; idToken?: string },
) {
  let config: oidc.Configuration;
  try {
    config = await getOidcConfiguration(env);
  } catch {
    throw new OidcUnavailableError();
  }

  try {
    const tokens = await oidc.refreshTokenGrant(config, input.refreshToken);
    const claims = tokens.claims();
    const subject = typeof claims?.sub === "string" && claims.sub ? claims.sub : input.subject;
    if (!tokens.access_token || subject !== input.subject) {
      throw new OidcRefreshRejectedError();
    }
    const expiresIn = tokens.expiresIn() ?? 900;
    return {
      issuer: input.issuer,
      subject,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? input.refreshToken,
      idToken: tokens.id_token ?? input.idToken,
      accessTokenExpiresAt: Date.now() + Math.max(0, expiresIn) * 1000,
    };
  } catch (error) {
    if (error instanceof OidcRefreshRejectedError || isInvalidGrant(error)) {
      throw new OidcRefreshRejectedError();
    }
    throw new OidcUnavailableError();
  }
}

export async function revokeAuthorizationToken(env: ServerEnv, token: string) {
  try {
    const config = await getOidcConfiguration(env);
    await oidc.tokenRevocation(config, token, { token_type_hint: "refresh_token" });
    return true;
  } catch {
    return false;
  }
}

export async function buildSignOutUrl(env: ServerEnv, idToken?: string, state?: string) {
  try {
    const config = await getOidcConfiguration(env);
    const parameters: Record<string, string> = {
      post_logout_redirect_uri: env.OIDC_POST_LOGOUT_REDIRECT_URI,
      client_id: env.OIDC_CLIENT_ID,
    };
    if (idToken) parameters.id_token_hint = idToken;
    if (state) parameters.state = state;
    return oidc.buildEndSessionUrl(config, parameters).toString();
  } catch {
    return null;
  }
}
