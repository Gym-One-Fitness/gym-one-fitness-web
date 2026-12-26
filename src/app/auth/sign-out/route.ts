import { NextResponse, type NextRequest } from "next/server";

import { webOrigin } from "@/config/env";
import { clearSessionCookies, redirectNoStore } from "@/server/http";
import { buildSignOutUrl, revokeAuthorizationToken } from "@/server/oidc";
import {
  SESSION_COOKIE,
  hasTrustedOrigin,
  verifyCsrf,
} from "@/server/request-security";
import { getRuntimeEnv, getSessionStore } from "@/server/runtime";

function forbidden() {
  return new NextResponse("Forbidden", {
    status: 403,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export async function POST(request: NextRequest) {
  const env = getRuntimeEnv();
  if (!hasTrustedOrigin(request, env)) {
    return forbidden();
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return forbidden();
  }

  const sessionId = request.cookies.get(SESSION_COOKIE)?.value;
  if (!sessionId) {
    return clearSessionCookies(redirectNoStore(new URL("/signed-out", webOrigin(env))));
  }

  const store = getSessionStore(env);
  let session;
  try {
    session = await store.getSession(sessionId, { touch: false });
  } catch {
    return clearSessionCookies(
      redirectNoStore(new URL("/signed-out?revocation=unconfirmed", webOrigin(env))),
    );
  }

  if (!session) {
    return clearSessionCookies(redirectNoStore(new URL("/signed-out", webOrigin(env))));
  }

  if (!verifyCsrf(session.bundle.csrfToken, form.get("csrfToken"))) {
    return forbidden();
  }

  let revoked = true;
  if (session.bundle.refreshToken) {
    revoked = await revokeAuthorizationToken(env, session.bundle.refreshToken);
  }

  let deleted = true;
  try {
    await store.deleteSession(sessionId);
  } catch {
    deleted = false;
  }

  if (!revoked || !deleted) {
    return clearSessionCookies(
      redirectNoStore(new URL("/signed-out?revocation=unconfirmed", webOrigin(env))),
    );
  }

  const endSessionUrl = await buildSignOutUrl(env, session.bundle.idToken);
  return clearSessionCookies(
    redirectNoStore(endSessionUrl ?? new URL("/signed-out", webOrigin(env))),
  );
}

export function GET() {
  return NextResponse.json(
    { error: "Method not allowed" },
    { status: 405, headers: { "Cache-Control": "no-store" } },
  );
}
