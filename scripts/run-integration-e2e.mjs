import { spawn } from "node:child_process";
import { startApiFixture } from "../tests/fixtures/api-server.mjs";
import { startIdentityServer } from "../tests/fixtures/identity-server.mjs";
import { startPostgresFixture } from "../tests/fixtures/postgres.mjs";

const PORT = "3200";
const webOrigin = `http://127.0.0.1:${PORT}`;
const redirectUri = `${webOrigin}/oidc/callback`;
const postLogoutRedirectUri = `${webOrigin}/signed-out`;
const clientId = "gym-web";
const oidcClientValue = process.env.E2E_FIXTURE_OIDC_CLIENT_VALUE ?? "fictional-e2e-oidc-value";
const sessionValue = process.env.E2E_FIXTURE_SESSION_VALUE ?? "fictional-e2e-session-value-with-at-least-32-chars";

let postgres;
let identity;
let api;

async function cleanup() {
  await api?.close().catch(() => undefined);
  await identity?.close().catch(() => undefined);
  postgres?.stop();
}

try {
  postgres = await startPostgresFixture();
  identity = await startIdentityServer({
    port: 0,
    clientId,
    clientSecret: oidcClientValue,
    redirectUri,
    postLogoutRedirectUri,
  });
  api = await startApiFixture({
    port: 0,
    issuer: identity.url,
    jwksUrl: `${identity.url}/jwks`,
  });

  const env = {
    ...process.env,
    API_ORIGIN: api.url,
    OIDC_ISSUER: identity.url,
    OIDC_CLIENT_ID: clientId,
    OIDC_REDIRECT_URI: redirectUri,
    OIDC_POST_LOGOUT_REDIRECT_URI: postLogoutRedirectUri,
    OIDC_CLIENT_SECRET: oidcClientValue,
    SESSION_KEY: sessionValue,
    SESSION_DATABASE_URL: postgres.sessionsUrl,
    WEB_PREVIEW_MODE: "false",
    E2E_FIXTURE_API_URL: api.url,
    E2E_FIXTURE_IDENTITY_URL: identity.url,
    E2E_FIXTURE_ADMIN_URL: postgres.adminUrl,
    E2E_FIXTURE_SESSION_ADMIN_URL: postgres.sessionsAdminUrl,
    E2E_FIXTURE_PG_CONTAINER: postgres.containerName,
  };

  const child = spawn(
    "npx",
    ["playwright", "test", "--config", "playwright.integration.config.ts", ...process.argv.slice(2)],
    { env, stdio: "inherit" },
  );
  const exitCode = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
  process.exitCode = exitCode;
} catch (error) {
  console.error(error instanceof Error ? error.message : "Integration test startup failed.");
  process.exitCode = 1;
} finally {
  await cleanup();
}
