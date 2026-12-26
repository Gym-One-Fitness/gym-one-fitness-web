import { randomBytes } from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { createRemoteJWKSet, jwtVerify } from "jose";

function traceId() {
  return randomBytes(16).toString("hex");
}

function jsonResponse(response, status, body, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

function problem(response, status, type, title, code, detail, extraHeaders = {}) {
  jsonResponse(
    response,
    status,
    { type, title, status, code, detail, traceId: traceId() },
    extraHeaders,
  );
}

export async function startApiFixture(options = {}) {
  const port = Number(options.port ?? process.env.FIXTURE_API_PORT ?? 5100);
  const host = options.host ?? "127.0.0.1";
  const issuer = options.issuer ?? process.env.OIDC_ISSUER ?? "http://127.0.0.1:5101";
  const jwksUrl =
    options.jwksUrl ??
    (options.identityUrl ? `${options.identityUrl.replace(/\/$/, "")}/jwks` : `${issuer.replace(/\/$/, "")}/jwks`);
  const audience = options.audience ?? "gym.api";
  const accountId = options.accountId ?? "01a27100-0000-7000-8000-000000000001";
  const jwks = createRemoteJWKSet(new URL(jwksUrl));

  let mode = "ok";
  const stats = { accountRequests: 0, authenticatedRequests: 0 };

  async function readJson(request) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString("utf8");
    return text ? JSON.parse(text) : {};
  }

  async function handleAccount(request, response) {
    stats.accountRequests += 1;
    if (mode === "error") {
      problem(
        response,
        503,
        "https://api.gymonefitness.co.uk/errors/service-unavailable",
        "Service unavailable",
        "SERVICE_UNAVAILABLE",
        "The service is temporarily unavailable.",
      );
      return;
    }
    if (mode === "unauthenticated") {
      problem(
        response,
        401,
        "https://api.gymonefitness.co.uk/errors/authentication-required",
        "Sign-in required",
        "AUTHENTICATION_REQUIRED",
        "Sign in to view your account.",
        { "WWW-Authenticate": "Bearer" },
      );
      return;
    }
    if (mode === "deny") {
      problem(
        response,
        403,
        "https://api.gymonefitness.co.uk/errors/account-access-denied",
        "Access denied",
        "ACCOUNT_ACCESS_DENIED",
        "You do not have permission to view this account.",
      );
      return;
    }

    const header = request.headers.authorization;
    const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) {
      problem(
        response,
        401,
        "https://api.gymonefitness.co.uk/errors/authentication-required",
        "Sign-in required",
        "AUTHENTICATION_REQUIRED",
        "Sign in to view your account.",
        { "WWW-Authenticate": "Bearer" },
      );
      return;
    }

    try {
      const verified = await jwtVerify(token, jwks, { issuer, audience });
      const claims = verified.payload;
      const scope = typeof claims.scope === "string" ? claims.scope.split(" ") : [];
      const roles = typeof claims.role === "string" ? [claims.role] : [];
      if (
        typeof claims.sub !== "string" ||
        claims.sub !== "fictional-foundation-user" ||
        !scope.includes("gym.api") ||
        !roles.includes("Customer")
      ) {
        problem(
          response,
          403,
          "https://api.gymonefitness.co.uk/errors/account-access-denied",
          "Access denied",
          "ACCOUNT_ACCESS_DENIED",
          "You do not have permission to view this account.",
        );
        return;
      }
      stats.authenticatedRequests += 1;
      jsonResponse(response, 200, { accountId });
    } catch {
      problem(
        response,
        401,
        "https://api.gymonefitness.co.uk/errors/authentication-required",
        "Sign-in required",
        "AUTHENTICATION_REQUIRED",
        "Sign in to view your account.",
        { "WWW-Authenticate": "Bearer" },
      );
    }
  }

  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${host}:${port}`);
      if (request.method === "GET" && url.pathname === "/api/v1/account") {
        await handleAccount(request, response);
        return;
      }
      if (request.method === "GET" && url.pathname === "/__fixture/stats") {
        jsonResponse(response, 200, { mode, ...stats });
        return;
      }
      if (request.method === "POST" && url.pathname === "/__fixture/mode") {
        const body = await readJson(request);
        if (!["ok", "deny", "error", "unauthenticated"].includes(body.mode)) {
          jsonResponse(response, 400, { error: "Invalid fixture mode" });
          return;
        }
        mode = body.mode;
        jsonResponse(response, 200, { mode });
        return;
      }
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end("Not found");
    } catch {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end("Fixture error");
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const actualPort = server.address().port;
  const url = `http://${host}:${actualPort}`;

  return {
    url,
    port: actualPort,
    stats,
    setMode(nextMode) {
      mode = nextMode;
    },
    reset() {
      stats.accountRequests = 0;
      stats.authenticatedRequests = 0;
      mode = "ok";
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startApiFixture();
  console.log(`Fictional API fixture listening on ${server.url}`);
  const stop = async () => {
    await server.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
