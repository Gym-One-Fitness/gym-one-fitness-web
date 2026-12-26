// @vitest-environment node

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseServerEnv, type ServerEnv } from "@/config/env";
import {
  OidcRefreshRejectedError,
  beginAuthorization,
  buildSignOutUrl,
  clearOidcConfigurationCacheForTests,
  exchangeAuthorizationCode,
  refreshAuthorizationTokens,
  revokeAuthorizationToken,
} from "@/server/oidc";
import { startIdentityServer } from "../fixtures/identity-server.mjs";

type IdentityFixture = { url: string; close: () => Promise<void> };
let identity: IdentityFixture;
let env: ServerEnv;

async function authorizeWith(targetIdentity: IdentityFixture, targetEnv: ServerEnv) {
  const auth = await beginAuthorization(targetEnv);
  const authorizationUrl = new URL(auth.url);
  const response = await fetch(`${targetIdentity.url}/connect/authorize`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...Object.fromEntries(authorizationUrl.searchParams),
      password: "fictional-local-password",
    }),
    redirect: "manual",
  });
  expect(response.status).toBe(302);
  const location = response.headers.get("location");
  if (!location) throw new Error("Fixture did not redirect with a code");
  const callbackUrl = new URL(location);
  const tokens = await exchangeAuthorizationCode(targetEnv, callbackUrl, {
    state: auth.state,
    nonce: auth.nonce,
    codeVerifier: auth.codeVerifier,
  });
  return { auth, callbackUrl, tokens };
}

async function authorizeAndExchange() {
  return authorizeWith(identity, env);
}

beforeAll(async () => {
  identity = await startIdentityServer({
    port: 0,
    clientId: "gym-web",
    clientSecret: "fictional-oidc-client-secret",
    redirectUri: "http://localhost:3000/oidc/callback",
    postLogoutRedirectUri: "http://localhost:3000/signed-out",
  });
  env = parseServerEnv({
    API_ORIGIN: "http://localhost:5100",
    OIDC_ISSUER: identity.url,
    OIDC_CLIENT_ID: "gym-web",
    OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
    OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
    OIDC_CLIENT_SECRET: "fictional-oidc-client-secret",
    SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
    SESSION_DATABASE_URL: "postgresql://gym_web:fictional@localhost:55432/gym_one_sessions",
    WEB_PREVIEW_MODE: "false",
  });
});

afterAll(async () => {
  clearOidcConfigurationCacheForTests();
  await identity.close();
});

describe("OIDC BFF client", () => {
  it("uses exact callbacks, PKCE S256, state and nonce for the authorization request", async () => {
    const auth = await beginAuthorization(env);
    const url = new URL(auth.url);
    expect(url.origin).toBe(identity.url);
    expect(url.searchParams.get("client_id")).toBe("gym-web");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/oidc/callback");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    expect(url.searchParams.get("scope")).toBe("openid gym.api offline_access");
    expect(url.searchParams.get("state")).toBe(auth.state);
    expect(url.searchParams.get("nonce")).toBe(auth.nonce);
    expect(url.searchParams.get("code_verifier")).toBeNull();
  });

  it("only accepts the exact registered callback URL at the identity provider", async () => {
    const wrongCallbackEnv = parseServerEnv({
      API_ORIGIN: "http://localhost:5100",
      OIDC_ISSUER: identity.url,
      OIDC_CLIENT_ID: "gym-web",
      OIDC_REDIRECT_URI: "http://localhost:3999/oidc/callback",
      OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3999/signed-out",
      OIDC_CLIENT_SECRET: "fictional-oidc-client-secret",
      SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
      SESSION_DATABASE_URL: "postgresql://gym_web:fictional@localhost:55432/gym_one_sessions",
      WEB_PREVIEW_MODE: "false",
    });
    const auth = await beginAuthorization(wrongCallbackEnv);
    const response = await fetch(`${identity.url}/connect/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        ...Object.fromEntries(new URL(auth.url).searchParams),
        password: "fictional-local-password",
      }),
      redirect: "manual",
    });
    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe("Invalid redirect URI");
  });

  it("rejects an ID token with the wrong issuer or audience", async () => {
    const badIssuerIdentity = await startIdentityServer({
      port: 0,
      clientId: "gym-web",
      clientSecret: "fictional-oidc-client-secret",
      redirectUri: "http://localhost:3000/oidc/callback",
      postLogoutRedirectUri: "http://localhost:3000/signed-out",
      idTokenIssuer: "https://wrong-issuer.example",
    });
    const badAudienceIdentity = await startIdentityServer({
      port: 0,
      clientId: "gym-web",
      clientSecret: "fictional-oidc-client-secret",
      redirectUri: "http://localhost:3000/oidc/callback",
      postLogoutRedirectUri: "http://localhost:3000/signed-out",
      idTokenAudience: "another-client",
    });
    try {
      for (const targetIdentity of [badIssuerIdentity, badAudienceIdentity]) {
        const targetEnv = parseServerEnv({
          ...env,
          WEB_PREVIEW_MODE: "false",
          OIDC_ISSUER: targetIdentity.url,
          OIDC_CLIENT_SECRET: "fictional-oidc-client-secret",
        });
        await expect(authorizeWith(targetIdentity, targetEnv)).rejects.toThrow();
      }
    } finally {
      await badIssuerIdentity.close();
      await badAudienceIdentity.close();
    }
  });

  it("exchanges a valid code with state, nonce and PKCE and rejects tampered or reused callbacks", async () => {
    const { auth, callbackUrl, tokens } = await authorizeAndExchange();
    expect(tokens.subject).toBe("fictional-foundation-user");
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();
    expect(tokens.idToken).toBeTruthy();

    await expect(
      exchangeAuthorizationCode(env, callbackUrl, {
        state: "wrong-state",
        nonce: auth.nonce,
        codeVerifier: auth.codeVerifier,
      }),
    ).rejects.toThrow();

    await expect(
      exchangeAuthorizationCode(env, callbackUrl, {
        state: auth.state,
        nonce: auth.nonce,
        codeVerifier: auth.codeVerifier,
      }),
    ).rejects.toThrow();

    const second = await beginAuthorization(env);
    const wrongNonce = await fetch(`${identity.url}/connect/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        ...Object.fromEntries(new URL(second.url).searchParams),
        password: "fictional-local-password",
      }),
      redirect: "manual",
    });
    const secondLocation = wrongNonce.headers.get("location");
    if (!secondLocation) throw new Error("Fixture did not redirect with a code");
    const secondCallback = new URL(secondLocation);
    await expect(
      exchangeAuthorizationCode(env, secondCallback, {
        state: second.state,
        nonce: "wrong-nonce",
        codeVerifier: second.codeVerifier,
      }),
    ).rejects.toThrow();
  });

  it("rotates refresh tokens, rejects replay and revokes tokens", async () => {
    const { tokens } = await authorizeAndExchange();
    const refreshed = await refreshAuthorizationTokens(env, {
      refreshToken: tokens.refreshToken,
      issuer: env.OIDC_ISSUER,
      subject: tokens.subject,
      idToken: tokens.idToken,
    });
    expect(refreshed.accessToken).not.toBe(tokens.accessToken);
    expect(refreshed.refreshToken).not.toBe(tokens.refreshToken);
    expect(refreshed.subject).toBe(tokens.subject);

    await expect(
      refreshAuthorizationTokens(env, {
        refreshToken: tokens.refreshToken,
        issuer: env.OIDC_ISSUER,
        subject: tokens.subject,
        idToken: tokens.idToken,
      }),
    ).rejects.toBeInstanceOf(OidcRefreshRejectedError);

    await expect(
      refreshAuthorizationTokens(env, {
        refreshToken: refreshed.refreshToken,
        issuer: env.OIDC_ISSUER,
        subject: tokens.subject,
        idToken: tokens.idToken,
      }),
    ).rejects.toBeInstanceOf(OidcRefreshRejectedError);

    const fresh = await authorizeAndExchange();
    await expect(revokeAuthorizationToken(env, fresh.tokens.refreshToken)).resolves.toBe(true);
    await expect(
      refreshAuthorizationTokens(env, {
        refreshToken: fresh.tokens.refreshToken,
        issuer: env.OIDC_ISSUER,
        subject: fresh.tokens.subject,
        idToken: fresh.tokens.idToken,
      }),
    ).rejects.toBeInstanceOf(OidcRefreshRejectedError);
  });

  it("builds a sign-out URL with exact post-logout callback, id_token_hint and optional warning state", async () => {
    const { tokens } = await authorizeAndExchange();
    const signOut = await buildSignOutUrl(env, tokens.idToken, "session");
    expect(signOut).not.toBeNull();
    if (!signOut) throw new Error("Sign-out URL missing");
    const url = new URL(signOut);
    expect(`${url.origin}${url.pathname}`).toBe(`${identity.url}/connect/endsession`);
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe("http://localhost:3000/signed-out");
    expect(url.searchParams.get("id_token_hint")).toBe(tokens.idToken);
    expect(url.searchParams.get("client_id")).toBe("gym-web");
    expect(url.searchParams.get("state")).toBe("session");
  });
});
