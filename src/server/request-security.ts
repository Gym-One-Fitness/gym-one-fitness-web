import "server-only";

import { webOrigin, type ServerEnv } from "@/config/env";
import { safeEqualText } from "./session-crypto";

export const SESSION_COOKIE = "gym_session";
export const TRANSACTION_COOKIE = "gym_oidc_tx";

const RETURN_PATHS = new Set(["/account", "/admin", "/staff", "/trainer"]);

export function normalizeReturnTo(value: string | null | undefined, fallback = "/account") {
  if (value && RETURN_PATHS.has(value)) return value;
  return fallback;
}

export function requestOrigin(request: Request): string | null {
  const host = request.headers.get("host")?.trim();
  if (!host) return null;
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost && forwardedHost !== host) return null;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto ?? new URL(request.url).protocol.replace(":", "");
  return `${protocol}://${host}`;
}

export function hasTrustedOrigin(request: Request, env: ServerEnv) {
  const origin = request.headers.get("origin");
  return origin !== null && origin === webOrigin(env);
}

export function verifyCsrf(expected: string | undefined, provided: FormDataEntryValue | null) {
  if (!expected || typeof provided !== "string" || !provided) return false;
  return safeEqualText(expected, provided);
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function transactionCookieOptions() {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/oidc/callback",
    maxAge: 10 * 60,
  };
}
