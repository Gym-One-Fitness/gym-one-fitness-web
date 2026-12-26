import { NextResponse, type NextRequest } from "next/server";

import { webOrigin } from "@/config/env";
import { beginAuthorization } from "@/server/oidc";
import { redirectNoStore } from "@/server/http";
import {
  TRANSACTION_COOKIE,
  normalizeReturnTo,
  transactionCookieOptions,
} from "@/server/request-security";
import { getRuntimeEnv, getSessionStore } from "@/server/runtime";

export async function GET(request: NextRequest) {
  const env = getRuntimeEnv();
  const returnTo = normalizeReturnTo(request.nextUrl.searchParams.get("returnTo"), "/account");

  let authorization;
  try {
    authorization = await beginAuthorization(env);
    await getSessionStore(env).createAuthTransaction({
      state: authorization.state,
      browserToken: authorization.browserToken,
      nonce: authorization.nonce,
      codeVerifier: authorization.codeVerifier,
      returnTo,
    });
  } catch {
    return redirectNoStore(new URL("/account?error=sign-in-unavailable", webOrigin(env)));
  }

  const response = redirectNoStore(authorization.url);
  response.cookies.set(TRANSACTION_COOKIE, authorization.browserToken, transactionCookieOptions());
  return response;
}

export function POST() {
  return NextResponse.json(
    { error: "Method not allowed" },
    { status: 405, headers: { "Cache-Control": "no-store" } },
  );
}
