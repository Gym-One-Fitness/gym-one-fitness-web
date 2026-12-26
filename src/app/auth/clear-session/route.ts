import { NextResponse, type NextRequest } from "next/server";

import { webOrigin } from "@/config/env";
import { clearSessionCookies, redirectNoStore } from "@/server/http";
import { normalizeReturnTo } from "@/server/request-security";
import { getRuntimeEnv } from "@/server/runtime";

export async function GET(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }
  const env = getRuntimeEnv();
  const returnTo = normalizeReturnTo(request.nextUrl.searchParams.get("returnTo"), "/account");
  const reason = request.nextUrl.searchParams.get("reason");
  const target = new URL(returnTo, webOrigin(env));
  if (reason === "store-unavailable") {
    target.searchParams.set("error", "store-unavailable");
  } else {
    target.searchParams.set("reason", "sign-in-required");
  }

  return clearSessionCookies(redirectNoStore(target));
}
