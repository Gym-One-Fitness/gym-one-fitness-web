import { startApiFixture } from "../tests/fixtures/api-server.mjs";
import { startIdentityServer } from "../tests/fixtures/identity-server.mjs";
import { startPostgresFixture } from "../tests/fixtures/postgres.mjs";

const fixtureValues = {
  clientId: "gym-web",
  clientSecret: "local-example-not-a-real-secret",
  redirectUri: "http://localhost:3000/oidc/callback",
  postLogoutRedirectUri: "http://localhost:3000/signed-out",
  subject: "fictional-foundation-user",
  password: "fictional-local-password",
  sessionKey: "local-example-session-key-not-for-production",
  databasePassword: "local-example-not-a-real-password",
};

let postgres;
let identity;
let api;

try {
  postgres = await startPostgresFixture({
    containerName: "gym-web-local-postgres",
    port: 55432,
    adminPassword: "local-example-not-a-real-admin-password",
    webPassword: fixtureValues.databasePassword,
  });
  identity = await startIdentityServer({
    port: 5101,
    host: "127.0.0.1",
    clientId: fixtureValues.clientId,
    clientSecret: fixtureValues.clientSecret,
    redirectUri: fixtureValues.redirectUri,
    postLogoutRedirectUri: fixtureValues.postLogoutRedirectUri,
    subject: fixtureValues.subject,
    password: fixtureValues.password,
  });
  api = await startApiFixture({
    port: 5100,
    host: "127.0.0.1",
    issuer: identity.url,
    jwksUrl: `${identity.url}/jwks`,
  });

  console.log("Fictional local fixtures are running.");
  console.log("Set WEB_PREVIEW_MODE=false in .env.local and keep the example origins and database URL.");
  console.log("Start the web app with: npm run dev");
  console.log("Open http://localhost:3000/account and sign in as the seeded fictional customer.");
  console.log(`Seeded username: ${fixtureValues.subject}`);
  console.log(`Seeded password: ${fixtureValues.password}`);
  console.log(`Registered redirect URI: ${fixtureValues.redirectUri}`);
  console.log(`Registered post-logout URI: ${fixtureValues.postLogoutRedirectUri}`);
  console.log("Press Ctrl+C to stop the fixtures and remove the disposable PostgreSQL container.");
  await new Promise((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start the local fixtures.");
  await api?.close().catch(() => undefined);
  await identity?.close().catch(() => undefined);
  postgres?.stop();
  process.exitCode = 1;
} finally {
  await api?.close().catch(() => undefined);
  await identity?.close().catch(() => undefined);
  postgres?.stop();
}
