import "server-only";

import { NextResponse } from "next/server";

import {
  SESSION_COOKIE,
  TRANSACTION_COOKIE,
  sessionCookieOptions,
  transactionCookieOptions,
} from "./request-security";

export function redirectNoStore(url: URL | string) {
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function clearSessionCookies(response: NextResponse) {
  const expired = new Date(0);
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(0), expires: expired });
  response.cookies.set(TRANSACTION_COOKIE, "", {
    ...transactionCookieOptions(),
    maxAge: 0,
    expires: expired,
  });
  return response;
}
