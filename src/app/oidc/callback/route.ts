import { NextResponse, type NextRequest } from "next/server";

import { webOrigin } from "@/config/env";
import { redirectNoStore } from "@/server/http";
import { exchangeAuthorizationCode } from "@/server/oidc";
import {
  TRANSACTION_COOKIE,
  SESSION_COOKIE,
  normalizeReturnTo,
  requestOrigin,
  sessionCookieOptions,
  transactionCookieOptions,
} from "@/server/request-security";
import { getRuntimeEnv, getSessionStore } from "@/server/runtime";
import { createCsrfToken } from "@/server/session-crypto";
import { SESSION_ABSOLUTE_TTL_MS } from "@/server/session-store";

function rejectCallback(env: ReturnType<typeof getRuntimeEnv>, reason = "sign-in") {
  const response = redirectNoStore(
    new URL(`/account?error=${encodeURIComponent(reason)}`, webOrigin(env)),
  );
  response.cookies.set(TRANSACTION_COOKIE, "", {
    ...transactionCookieOptions(),
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
}

export async function GET(request: NextRequest) {
  const env = getRuntimeEnv();
  const expected = new URL(env.OIDC_REDIRECT_URI);
  const incoming = new URL(request.url);
  if (requestOrigin(request) !== expected.origin || incoming.pathname !== expected.pathname) {
    return rejectCallback(env);
  }
  const callbackUrl = new URL(`${expected.origin}${incoming.pathname}${incoming.search}`);

  const error = callbackUrl.searchParams.get("error");
  const state = callbackUrl.searchParams.get("state");
  const code = callbackUrl.searchParams.get("code");
  if (error || !state || !code) {
    return rejectCallback(env);
  }

  const browserToken = request.cookies.get(TRANSACTION_COOKIE)?.value;
  if (!browserToken) {
    return rejectCallback(env);
  }

  try {
    const store = getSessionStore(env);
    const transaction = await store.consumeAuthTransaction(state, browserToken);
    if (!transaction) {
      return rejectCallback(env);
    }

    const tokens = await exchangeAuthorizationCode(env, callbackUrl, {
      state,
      nonce: transaction.nonce,
      codeVerifier: transaction.codeVerifier,
    });

    const existingSessionId = request.cookies.get(SESSION_COOKIE)?.value;
    const { id } = await store.rotateSession(existingSessionId, {
      issuer: tokens.issuer,
      subject: tokens.subject,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      idToken: tokens.idToken,
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
      csrfToken: createCsrfToken(),
    });

    const response = redirectNoStore(
      new URL(normalizeReturnTo(transaction.returnTo), webOrigin(env)),
    );
    response.cookies.set(
      SESSION_COOKIE,
      id,
      sessionCookieOptions(Math.floor(SESSION_ABSOLUTE_TTL_MS / 1000)),
    );
    response.cookies.set(TRANSACTION_COOKIE, "", {
      ...sessionCookieOptions(0),
      path: "/oidc/callback",
      expires: new Date(0),
    });
    return response;
  } catch {
    return rejectCallback(env);
  }
}

export function POST() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405, headers: { "Cache-Control": "no-store" } });
}
