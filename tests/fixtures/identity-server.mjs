import { createHash, randomBytes, randomUUID } from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function htmlPage(title, body) {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`;
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function parseForm(text) {
  return new URLSearchParams(text);
}

function sha256Base64Url(value) {
  return createHash("sha256").update(value).digest("base64url");
}

export async function startIdentityServer(options = {}) {
  const port = Number(options.port ?? process.env.FIXTURE_IDENTITY_PORT ?? 5101);
  const host = options.host ?? "127.0.0.1";
  let publicUrl = (options.publicUrl ?? `http://${host}:${port}`).replace(/\/$/, "");
  const clientId = options.clientId ?? process.env.OIDC_CLIENT_ID ?? "gym-web";
  const clientSecret = options.clientSecret ?? process.env.OIDC_CLIENT_SECRET ?? "local-example-not-a-real-secret";
  const redirectUri = options.redirectUri ?? process.env.OIDC_REDIRECT_URI ?? "http://localhost:3000/oidc/callback";
  const postLogoutRedirectUri =
    options.postLogoutRedirectUri ?? process.env.OIDC_POST_LOGOUT_REDIRECT_URI ?? "http://localhost:3000/signed-out";
  const subject = options.subject ?? "fictional-foundation-user";
  const username = options.username ?? subject;
  const password = options.password ?? "fictional-local-password";
  const idTokenIssuer = options.idTokenIssuer;
  const idTokenAudience = options.idTokenAudience ?? clientId;

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const publicJwk = await exportJWK(publicKey);
  Object.assign(publicJwk, { kid: "fixture-key-1", alg: "RS256", use: "sig" });

  const codes = new Map();
  const refreshTokens = new Map();
  const families = new Map();
  const revokedAccessTokens = new Set();
  const stats = { tokenRequests: 0, refreshRequests: 0, revocations: 0, endSessionRequests: 0 };

  async function signAccessToken(tokenSubject) {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ scope: "gym.api", role: "Customer" })
      .setProtectedHeader({ alg: "RS256", kid: "fixture-key-1", typ: "JWT" })
      .setIssuer(publicUrl)
      .setAudience("gym.api")
      .setSubject(tokenSubject)
      .setJti(randomUUID())
      .setIssuedAt(now)
      .setExpirationTime(now + 900)
      .sign(privateKey);
  }

  async function signIdToken(tokenSubject, nonce) {
    const now = Math.floor(Date.now() / 1000);
    const builder = new SignJWT(nonce ? { nonce, auth_time: now } : { auth_time: now })
      .setProtectedHeader({ alg: "RS256", kid: "fixture-key-1", typ: "JWT" })
      .setIssuer(idTokenIssuer ?? publicUrl)
      .setAudience(idTokenAudience)
      .setSubject(tokenSubject)
      .setIssuedAt(now)
      .setExpirationTime(now + 900);
    return builder.sign(privateKey);
  }

  async function issueTokens(tokenSubject, nonce, scope, existingFamilyId) {
    const accessToken = await signAccessToken(tokenSubject);
    const idToken = await signIdToken(tokenSubject, nonce);
    const response = {
      token_type: "Bearer",
      access_token: accessToken,
      expires_in: 900,
      id_token: idToken,
      scope: scope || "openid gym.api offline_access",
    };
    if ((scope || "").includes("offline_access")) {
      const refreshToken = randomBytes(32).toString("base64url");
      const familyId = existingFamilyId ?? randomUUID();
      const now = Date.now();
      refreshTokens.set(refreshToken, {
        subject: tokenSubject,
        clientId,
        familyId,
        used: false,
        revoked: false,
        createdAt: now,
        absoluteExpiresAt: now + 90 * 24 * 60 * 60 * 1000,
      });
      const family = families.get(familyId) ?? new Set();
      family.add(refreshToken);
      families.set(familyId, family);
      response.refresh_token = refreshToken;
    }
    return response;
  }

  function getClientAuth(request, form) {
    const header = request.headers.authorization;
    let id;
    let secret;
    if (typeof header === "string" && header.startsWith("Basic ")) {
      const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
      const index = decoded.indexOf(":");
      if (index > 0) {
        id = decodeURIComponent(decoded.slice(0, index));
        secret = decodeURIComponent(decoded.slice(index + 1));
      }
    }
    if (!id) {
      id = form.get("client_id") ?? undefined;
      secret = form.get("client_secret") ?? undefined;
    }
    return { id, secret };
  }

  function validClient(auth) {
    return auth.id === clientId && auth.secret === clientSecret;
  }

  function json(res, status, body) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(body));
  }

  function redirect(res, location) {
    res.writeHead(302, { Location: location, "Cache-Control": "no-store" });
    res.end();
  }

  function validateAuthorization(parameters) {
    if (parameters.get("client_id") !== clientId) return "Unknown client";
    if (parameters.get("redirect_uri") !== redirectUri) return "Invalid redirect URI";
    if (parameters.get("response_type") !== "code") return "Invalid response type";
    if (!(parameters.get("scope") ?? "").includes("openid")) return "Missing openid scope";
    if (parameters.get("code_challenge_method") !== "S256" || !parameters.get("code_challenge")) return "PKCE required";
    if (!parameters.get("state") || !parameters.get("nonce")) return "State and nonce required";
    return null;
  }

  function authorize(parameters) {
    const error = validateAuthorization(parameters);
    if (error) return { error };
    const code = randomBytes(32).toString("base64url");
    codes.set(code, {
      clientId,
      redirectUri: parameters.get("redirect_uri"),
      codeChallenge: parameters.get("code_challenge"),
      nonce: parameters.get("nonce"),
      scope: parameters.get("scope"),
      subject,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    target.searchParams.set("state", parameters.get("state"));
    return { target };
  }

  function handleAuthorizeGet(request, response) {
    const url = new URL(request.url, publicUrl);
    const parameters = url.searchParams;
    const error = validateAuthorization(parameters);
    if (error) {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end(error);
      return;
    }
    const hidden = Array.from(parameters.entries())
      .map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`)
      .join("");
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    response.end(
      htmlPage(
        "Fictional local sign-in",
        `<p>Seeded fictional account: ${escapeHtml(username)}</p><form method="post" action="/connect/authorize">${hidden}<label>Password <input name="password" type="password" value="${escapeHtml(password)}"></label><button type="submit">Sign in as fictional customer</button></form>`,
      ),
    );
  }

  async function handleAuthorizePost(request, response) {
    const form = parseForm(await readBody(request));
    if (form.get("username") && form.get("username") !== username) {
      response.writeHead(401, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end("Invalid fictional credentials");
      return;
    }
    if (form.get("password") !== password) {
      response.writeHead(401, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end("Invalid fictional credentials");
      return;
    }
    const result = authorize(form);
    if (result.error) {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end(result.error);
      return;
    }
    redirect(response, result.target.toString());
  }

  async function handleToken(request, response) {
    stats.tokenRequests += 1;
    const form = parseForm(await readBody(request));
    if (!validClient(getClientAuth(request, form))) {
      json(response, 401, { error: "invalid_client", error_description: "Client authentication failed" });
      return;
    }
    const grantType = form.get("grant_type");
    if (grantType === "authorization_code") {
      const code = form.get("code");
      const record = code ? codes.get(code) : undefined;
      if (
        !record ||
        record.expiresAt <= Date.now() ||
        record.redirectUri !== form.get("redirect_uri") ||
        record.clientId !== clientId
      ) {
        json(response, 400, { error: "invalid_grant", error_description: "Invalid authorization code" });
        return;
      }
      const verifier = form.get("code_verifier") ?? "";
      if (sha256Base64Url(verifier) !== record.codeChallenge) {
        json(response, 400, { error: "invalid_grant", error_description: "Invalid PKCE verifier" });
        return;
      }
      codes.delete(code);
      json(response, 200, await issueTokens(record.subject, record.nonce, record.scope));
      return;
    }
    if (grantType === "refresh_token") {
      stats.refreshRequests += 1;
      const token = form.get("refresh_token");
      const record = token ? refreshTokens.get(token) : undefined;
      if (!record || record.revoked || record.absoluteExpiresAt <= Date.now()) {
        json(response, 400, { error: "invalid_grant", error_description: "Invalid refresh token" });
        return;
      }
      if (record.used) {
        for (const familyToken of families.get(record.familyId) ?? []) {
          const member = refreshTokens.get(familyToken);
          if (member) member.revoked = true;
        }
        json(response, 400, { error: "invalid_grant", error_description: "Refresh token replayed" });
        return;
      }
      record.used = true;
      const issued = await issueTokens(record.subject, undefined, "openid gym.api offline_access", record.familyId);
      json(response, 200, issued);
      return;
    }
    json(response, 400, { error: "unsupported_grant_type" });
  }

  async function handleRevocation(request, response) {
    stats.revocations += 1;
    const form = parseForm(await readBody(request));
    if (!validClient(getClientAuth(request, form))) {
      json(response, 401, { error: "invalid_client" });
      return;
    }
    const token = form.get("token");
    if (token) {
      const record = refreshTokens.get(token);
      if (record) {
        for (const familyToken of families.get(record.familyId) ?? []) {
          const member = refreshTokens.get(familyToken);
          if (member) member.revoked = true;
        }
      } else {
        revokedAccessTokens.add(token);
      }
    }
    response.writeHead(200, { "Cache-Control": "no-store" });
    response.end();
  }

  async function handleEndSession(request, response) {
    stats.endSessionRequests += 1;
    const url = new URL(request.url, publicUrl);
    const target = url.searchParams.get("post_logout_redirect_uri");
    if (!target || target !== postLogoutRedirectUri) {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end("Invalid post logout redirect");
      return;
    }
    const redirectTarget = new URL(target);
    const state = url.searchParams.get("state");
    if (state) redirectTarget.searchParams.set("state", state);
    redirect(response, redirectTarget.toString());
  }

  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, publicUrl);
      if (request.method === "GET" && url.pathname === "/.well-known/openid-configuration") {
        json(response, 200, {
          issuer: publicUrl,
          authorization_endpoint: `${publicUrl}/connect/authorize`,
          token_endpoint: `${publicUrl}/connect/token`,
          jwks_uri: `${publicUrl}/jwks`,
          revocation_endpoint: `${publicUrl}/connect/revocation`,
          end_session_endpoint: `${publicUrl}/connect/endsession`,
          response_types_supported: ["code"],
          subject_types_supported: ["public"],
          id_token_signing_alg_values_supported: ["RS256"],
          scopes_supported: ["openid", "gym.api", "offline_access"],
          token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"],
          code_challenge_methods_supported: ["S256"],
          grant_types_supported: ["authorization_code", "refresh_token"],
        });
        return;
      }
      if (request.method === "GET" && url.pathname === "/jwks") {
        json(response, 200, { keys: [publicJwk] });
        return;
      }
      if (request.method === "GET" && url.pathname === "/connect/authorize") {
        handleAuthorizeGet(request, response);
        return;
      }
      if (request.method === "POST" && url.pathname === "/connect/authorize") {
        await handleAuthorizePost(request, response);
        return;
      }
      if (request.method === "POST" && url.pathname === "/connect/token") {
        await handleToken(request, response);
        return;
      }
      if (request.method === "POST" && url.pathname === "/connect/revocation") {
        await handleRevocation(request, response);
        return;
      }
      if (request.method === "GET" && url.pathname === "/connect/endsession") {
        await handleEndSession(request, response);
        return;
      }
      if (request.method === "GET" && url.pathname === "/__fixture/stats") {
        json(response, 200, stats);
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
  if (options.publicUrl === undefined && port === 0) {
    publicUrl = `http://${host}:${actualPort}`;
  }
  const url = publicUrl;

  return {
    url,
    port: actualPort,
    stats,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startIdentityServer();
  console.log(`Fictional identity fixture listening on ${server.url}`);
  const stop = async () => {
    await server.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
