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
import type { SignOutWarningCode } from "@/server/sign-out-state";

function forbidden() {
  return new NextResponse("Forbidden", {
    status: 403,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

function signedOutRedirect(
  env: ReturnType<typeof getRuntimeEnv>,
  warnings: readonly SignOutWarningCode[] = [],
) {
  const target = new URL("/signed-out", webOrigin(env));
  if (warnings.length > 0) target.searchParams.set("unconfirmed", warnings.join(","));
  return clearSessionCookies(redirectNoStore(target));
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
    return signedOutRedirect(env);
  }

  const store = getSessionStore(env);
  let session;
  try {
    session = await store.getSession(sessionId, { touch: false });
  } catch {
    return signedOutRedirect(env, ["revocation", "session", "identity"]);
  }

  if (!session) {
    return signedOutRedirect(env);
  }

  if (!verifyCsrf(session.bundle.csrfToken, form.get("csrfToken"))) {
    return forbidden();
  }

  const warnings: SignOutWarningCode[] = [];

  if (session.bundle.refreshToken) {
    const revoked = await revokeAuthorizationToken(env, session.bundle.refreshToken);
    if (!revoked) warnings.push("revocation");
  }

  try {
    await store.deleteSession(sessionId);
  } catch {
    warnings.push("session");
  }

  const endSessionUrl = await buildSignOutUrl(
    env,
    session.bundle.idToken,
    warnings.length > 0 ? warnings.join(",") : undefined,
  );
  if (!endSessionUrl) {
    warnings.push("identity");
    return signedOutRedirect(env, warnings);
  }

  return clearSessionCookies(redirectNoStore(endSessionUrl));
}

export function GET() {
  return NextResponse.json(
    { error: "Method not allowed" },
    { status: 405, headers: { "Cache-Control": "no-store" } },
  );
}
