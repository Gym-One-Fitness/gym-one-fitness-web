import { Client } from "pg";
import { expect, test, type Page } from "@playwright/test";

const accountId = "01a27100-0000-7000-8000-000000000001";
const apiUrl = process.env.E2E_FIXTURE_API_URL;
const identityUrl = process.env.E2E_FIXTURE_IDENTITY_URL;
const adminUrl = process.env.E2E_FIXTURE_ADMIN_URL;
const sessionAdminUrl = process.env.E2E_FIXTURE_SESSION_ADMIN_URL;
if (!apiUrl || !identityUrl || !adminUrl || !sessionAdminUrl) {
  throw new Error(
    "Fixture URLs are required; run npm run test:e2e:integration so the disposable fixtures start automatically.",
  );
}
const expectedClientSecret = process.env.OIDC_CLIENT_SECRET;
const expectedSessionKey = process.env.SESSION_KEY;
const expectedSessionDatabaseUrl = process.env.SESSION_DATABASE_URL;
if (!expectedClientSecret || !expectedSessionKey || !expectedSessionDatabaseUrl) {
  throw new Error(
    "Fixture OIDC client secret, session key and session database URL environment values are required.",
  );
}
let expectedSessionDatabasePassword = "";
try {
  expectedSessionDatabasePassword = decodeURIComponent(new URL(expectedSessionDatabaseUrl).password);
} catch {
  throw new Error("Fixture SESSION_DATABASE_URL could not be parsed.");
}
if (!expectedSessionDatabasePassword) {
  throw new Error("Fixture SESSION_DATABASE_URL must include a runtime password.");
}

function expectAbsent(content: string, marker: string, message: string) {
  expect(content.includes(marker), message).toBe(false);
}

async function setApiMode(mode: "ok" | "deny" | "error" | "unauthenticated") {
  const response = await fetch(`${apiUrl}/__fixture/mode`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  expect(response.ok).toBeTruthy();
}

async function apiStats(): Promise<{ accountRequests: number; authenticatedRequests: number }> {
  const response = await fetch(`${apiUrl}/__fixture/stats`);
  expect(response.ok).toBeTruthy();
  return response.json();
}

async function identityStats(): Promise<{
  tokenRequests: number;
  refreshRequests: number;
  revocations: number;
  endSessionRequests: number;
}> {
  const response = await fetch(`${identityUrl}/__fixture/stats`);
  expect(response.ok).toBeTruthy();
  return response.json();
}

async function withDatabaseConnection<T>(
  connectionString: string,
  callback: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await callback(client);
  } finally {
    await client.end();
  }
}

async function setSessionStoreAvailable(available: boolean) {
  await withDatabaseConnection(adminUrl!, async (client) => {
    await client.query(`ALTER DATABASE gym_one_sessions ALLOW_CONNECTIONS ${available ? "true" : "false"}`);
    if (!available) {
      await client.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'gym_one_sessions' AND pid <> pg_backend_pid()",
      );
    }
  });
}

async function clearAuthTransactions() {
  await withDatabaseConnection(sessionAdminUrl!, async (client) => {
    await client.query("DELETE FROM web.auth_transactions");
  });
}

async function clearSessions() {
  await withDatabaseConnection(sessionAdminUrl!, async (client) => {
    await client.query("DELETE FROM web.sessions");
  });
}

async function sessionRows() {
  return withDatabaseConnection(sessionAdminUrl!, async (client) => {
    const result = await client.query("SELECT count(*)::int AS count FROM web.sessions");
    return result.rows[0].count as number;
  });
}

async function signInAsFictionalCustomer(page: Page) {
  await page.goto("/account");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page).toHaveURL(/\/connect\/authorize/);
  await page.getByRole("button", { name: "Sign in as fictional customer" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("Account loaded")).toBeVisible();
  await expect(page.getByText(accountId)).toBeVisible();
}

test.beforeEach(async () => {
  await setApiMode("ok");
  await setSessionStoreAvailable(true);
});

test.afterEach(async () => {
  await setSessionStoreAvailable(true);
});

test("signed-out direct portal routes reveal no private content and mark responses no-store", async ({
  page,
}) => {
  const before = await apiStats();
  for (const route of ["/account", "/admin", "/staff", "/trainer"]) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["cache-control"]).toBe("no-store");
    await expect(page.getByText("You’re signed out")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await expect(page.getByText(accountId)).toHaveCount(0);
    await expect(page.getByText("Account loaded")).toHaveCount(0);
  }

  await page.setExtraHTTPHeaders({ Authorization: "Bearer caller-supplied-fiction-token" });
  const bearerResponse = await page.goto("/account");
  expect(bearerResponse?.status()).toBe(200);
  await expect(page.getByText("You’re signed out")).toBeVisible();
  expect(await page.content()).not.toContain(accountId);

  const after = await apiStats();
  expect(after.accountRequests).toBe(before.accountRequests);
  expect(after.authenticatedRequests).toBe(before.authenticatedRequests);
});

test("the confidential OIDC flow shows only the fictional account ID with an opaque host-only cookie", async ({
  page,
}) => {
  const before = await apiStats();
  const identityBefore = await identityStats();
  const exposedBodies: string[] = [];
  const bodyReads: Promise<void>[] = [];
  page.on("response", (response) => {
    const url = response.url();
    if (!url.startsWith("http://127.0.0.1:3200/")) return;
    if (url.includes("/_next/static/") || url.includes("__nextjs_font")) return;
    const contentType = response.headers()["content-type"] ?? "";
    if (!/(text\/html|application\/json|text\/x-component)/.test(contentType)) return;
    bodyReads.push(
      response
        .text()
        .then((body) => {
          exposedBodies.push(body);
        })
        .catch(() => undefined),
    );
  });

  await page.goto("/account");
  const signInResponsePromise = page.waitForResponse(
    (response) => response.url().includes("/auth/sign-in") && response.status() === 303,
  );
  await page.getByRole("link", { name: "Sign in" }).first().click();
  const signInResponse = await signInResponsePromise;
  expect(signInResponse.headers()["cache-control"]).toBe("no-store");
  await expect(page).toHaveURL(/\/connect\/authorize/);

  const transactionCookie = (await page.context().cookies()).find(
    (cookie) => cookie.name === "gym_oidc_tx",
  );
  expect(transactionCookie).toBeDefined();
  const transactionValue = transactionCookie?.value ?? "";
  expect(/^[A-Za-z0-9_-]{40,}$/.test(transactionValue)).toBe(true);
  expect(transactionCookie?.httpOnly).toBe(true);
  expect(transactionCookie?.secure).toBe(true);
  expect(transactionCookie?.sameSite).toBe("Lax");
  expect(transactionCookie?.path).toBe("/oidc/callback");
  expect(transactionCookie?.domain).toBe("127.0.0.1");

  const callbackResponsePromise = page.waitForResponse((response) =>
    response.url().includes("/oidc/callback"),
  );
  await page.getByRole("button", { name: "Sign in as fictional customer" }).click();
  const callbackResponse = await callbackResponsePromise;
  expect(callbackResponse.headers()["cache-control"]).toBe("no-store");
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("Account loaded")).toBeVisible();
  await expect(page.getByText(accountId)).toBeVisible();

  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === "gym_session");
  expect(session).toBeDefined();
  expect(session?.httpOnly).toBe(true);
  expect(session?.secure).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  expect(session?.path).toBe("/");
  expect(session?.domain).toBe("127.0.0.1");
  const sessionValue = session?.value ?? "";
  expect(/^[A-Za-z0-9_-]{40,}$/.test(sessionValue)).toBe(true);
  expect(cookies.some((cookie) => cookie.name === "gym_oidc_tx")).toBe(false);

  const browserState = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
    cookie: document.cookie,
  }));
  expect(browserState.local).toEqual([]);
  expect(browserState.session.every((key) => key === "gym-one-fitness:route-focus-path")).toBe(true);
  expect(browserState.session).not.toContain("gym-one-fitness:route-focus-trigger");
  expect(browserState.cookie === "").toBe(true);

  const html = await page.content();
  const fixedMarkers = [
    ["configured OIDC client secret", expectedClientSecret],
    ["configured session key", expectedSessionKey],
    ["session database URL", expectedSessionDatabaseUrl],
    ["fixture database password", expectedSessionDatabasePassword],
    ["access token marker", "access_token"],
    ["refresh token marker", "refresh_token"],
    ["transaction cookie value", transactionValue],
    ["session cookie value", sessionValue],
  ] as const;
  for (const [label, marker] of fixedMarkers) {
    expectAbsent(html, marker, `HTML must not expose the ${label}.`);
  }

  await Promise.all(bodyReads);
  for (const body of exposedBodies) {
    const bodyMarkers = [
      ...fixedMarkers,
      ["id token marker", "id_token"],
      ["session database name", "gym_one_sessions"],
    ] as const;
    for (const [label, marker] of bodyMarkers) {
      expectAbsent(body, marker, `Response body must not expose the ${label}.`);
    }
  }

  const response = await page.request.get("/account");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.text()).toContain(accountId);

  const after = await apiStats();
  expect(after.authenticatedRequests).toBeGreaterThan(before.authenticatedRequests);
  const identityAfter = await identityStats();
  expect(identityAfter.tokenRequests).toBeGreaterThan(identityBefore.tokenRequests);
});

test("sign-out clears browser and server state, revokes the refresh token and ends the identity session", async ({
  page,
}) => {
  const identityBefore = await identityStats();
  await signInAsFictionalCustomer(page);
  const sessionsBefore = await sessionRows();
  expect(sessionsBefore).toBeGreaterThanOrEqual(1);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/signed-out$/);
  await expect(page.getByRole("heading", { level: 1, name: "You’re signed out" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("You’re signed out");
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "gym_session")).toBe(false);
  expect(await sessionRows()).toBe(sessionsBefore - 1);

  const identityAfter = await identityStats();
  expect(identityAfter.revocations - identityBefore.revocations).toBe(1);
  expect(identityAfter.endSessionRequests - identityBefore.endSessionRequests).toBe(1);

  await page.goBack();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(accountId)).toHaveCount(0);
  await expect(page.getByText("Account loaded")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();

  const newTab = await page.context().newPage();
  await newTab.goto("/account");
  await expect(newTab.getByText("You’re signed out")).toBeVisible();
  await expect(newTab.getByText(accountId)).toHaveCount(0);
  await newTab.close();
});

test("signing in again rotates the session identifier and invalidates the previous cookie", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAsFictionalCustomer(page);
  const firstCookie = (await context.cookies()).find((cookie) => cookie.name === "gym_session");
  expect(firstCookie).toBeDefined();

  await page.goto("/auth/sign-in?returnTo=%2Faccount");
  await expect(page).toHaveURL(/\/connect\/authorize/);
  await page.getByRole("button", { name: "Sign in as fictional customer" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(accountId)).toBeVisible();
  const secondCookie = (await context.cookies()).find((cookie) => cookie.name === "gym_session");
  const firstSessionValue = firstCookie?.value ?? "";
  const secondSessionValue = secondCookie?.value ?? "";
  expect(/^[A-Za-z0-9_-]{40,}$/.test(firstSessionValue)).toBe(true);
  expect(/^[A-Za-z0-9_-]{40,}$/.test(secondSessionValue)).toBe(true);
  expect(secondSessionValue === firstSessionValue).toBe(false);

  const oldContext = await browser.newContext();
  await oldContext.addCookies([
    { name: "gym_session", value: firstSessionValue, url: "http://127.0.0.1:3200/" },
  ]);
  const oldPage = await oldContext.newPage();
  const before = await apiStats();
  await oldPage.goto("/account");
  await expect(oldPage.getByText("You’re signed out")).toBeVisible();
  await expect(oldPage.getByText(accountId)).toHaveCount(0);
  const after = await apiStats();
  expect(after.accountRequests).toBe(before.accountRequests);

  await oldContext.close();
  await context.close();
});

test("invalid, replayed or expired callbacks and stale session cookies are rejected without a session", async ({
  page,
  browser,
}) => {
  let callbackUrl: string | undefined;
  page.on("request", (request) => {
    if (request.url().includes("/oidc/callback")) callbackUrl = request.url();
  });
  await signInAsFictionalCustomer(page);
  expect(callbackUrl).toBeTruthy();

  const sessionBeforeRejectedCallback = (await page.context().cookies()).find(
    (cookie) => cookie.name === "gym_session",
  );
  await page.goto("/oidc/callback?code=invalid&state=invalid");
  await expect(page).toHaveURL(/\/account\?error=sign-in$/);
  await expect(page.getByText("Account loaded")).toBeVisible();
  await expect(page.getByText(accountId)).toBeVisible();
  const sessionAfterRejectedCallback = (await page.context().cookies()).find(
    (cookie) => cookie.name === "gym_session",
  );
  expect(sessionAfterRejectedCallback?.value === sessionBeforeRejectedCallback?.value).toBe(true);

  const replayContext = await browser.newContext();
  const replayPage = await replayContext.newPage();
  const replayResponse = await replayPage.goto(callbackUrl!);
  expect(replayResponse?.url()).toContain("/account");
  await expect(replayPage.getByText("You’re signed out")).toBeVisible();
  expect((await replayContext.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);

  const badContext = await browser.newContext();
  const badPage = await badContext.newPage();
  const badUrl = new URL(callbackUrl!);
  badUrl.searchParams.set("state", "tampered-state");
  await badPage.goto(badUrl.toString());
  await expect(badPage).toHaveURL(/\/account\?error=sign-in/);
  await expect(badPage.getByText("You’re signed out")).toBeVisible();
  expect((await badContext.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);

  const expiredContext = await browser.newContext();
  const expiredPage = await expiredContext.newPage();
  await expiredPage.goto("/account");
  await expiredPage.getByRole("link", { name: "Sign in" }).first().click();
  await expect(expiredPage).toHaveURL(/\/connect\/authorize/);
  await clearAuthTransactions();
  await expiredPage.getByRole("button", { name: "Sign in as fictional customer" }).click();
  await expect(expiredPage).toHaveURL(/\/account\?error=sign-in$/);
  await expect(expiredPage.getByText("You’re signed out")).toBeVisible();
  expect((await expiredContext.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);

  const staleContext = await browser.newContext();
  await staleContext.addCookies([
    { name: "gym_session", value: "stale-fiction-cookie", url: "http://127.0.0.1:3200/" },
  ]);
  const stalePage = await staleContext.newPage();
  const before = await apiStats();
  await stalePage.goto("/account");
  await expect(stalePage).toHaveURL(/\/account\?reason=sign-in-required$/);
  await expect(stalePage.getByText("You’re signed out")).toBeVisible();
  expect((await staleContext.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);
  const after = await apiStats();
  expect(after.accountRequests).toBe(before.accountRequests);

  await replayContext.close();
  await badContext.close();
  await expiredContext.close();
  await staleContext.close();
});

test("the transaction cookie is scoped and cannot be used as a session; caller bearer tokens are ignored", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const response = await context.request.get("/auth/sign-in?returnTo=https://attacker.example", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const location = new URL(response.headers()["location"]);
  expect(`${location.origin}${location.pathname}`).toBe(`${identityUrl}/connect/authorize`);
  expect(location.href).not.toContain("attacker.example");
  const setCookie = response.headers()["set-cookie"] ?? "";
  expect(setCookie.includes("gym_oidc_tx=")).toBe(true);
  expect(setCookie.includes("Path=/oidc/callback")).toBe(true);
  expect(setCookie.includes("HttpOnly")).toBe(true);
  expect(setCookie.includes("Secure")).toBe(true);
  expect(/SameSite=lax/i.test(setCookie)).toBe(true);
  expect(setCookie.includes("Domain=")).toBe(false);

  const transactionCookie = (await context.cookies()).find((cookie) => cookie.name === "gym_oidc_tx");
  expect(transactionCookie).toBeDefined();
  expect(transactionCookie?.path).toBe("/oidc/callback");
  expect(/^[A-Za-z0-9_-]{40,}$/.test(transactionCookie?.value ?? "")).toBe(true);

  await context.addCookies([
    { name: "gym_session", value: transactionCookie!.value, url: "http://127.0.0.1:3200/" },
  ]);
  const page = await context.newPage();
  await page.setExtraHTTPHeaders({ Authorization: "Bearer caller-supplied-fiction-token" });
  const before = await apiStats();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account\?reason=sign-in-required$/);
  await expect(page.getByText("You’re signed out")).toBeVisible();
  expect((await context.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);
  const after = await apiStats();
  expect(after.accountRequests).toBe(before.accountRequests);
  expect(after.authenticatedRequests).toBe(before.authenticatedRequests);
  await context.close();
});

test("a revoked server session requires fresh sign-in without an API call", async ({ page }) => {
  await signInAsFictionalCustomer(page);
  const before = await apiStats();
  await clearSessions();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account\?reason=sign-in-required$/);
  await expect(page.getByText("You’re signed out")).toBeVisible();
  await expect(page.getByText("Your previous session has ended.")).toBeVisible();
  expect((await page.context().cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);
  const after = await apiStats();
  expect(after.accountRequests).toBe(before.accountRequests);
  expect(after.authenticatedRequests).toBe(before.authenticatedRequests);
});

test("store unavailability closes a private request and provides retry and fresh sign-in after recovery", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAsFictionalCustomer(page);
  const before = await apiStats();
  try {
    await setSessionStoreAvailable(false);
    const response = await page.goto("/account");
    expect(response?.headers()["cache-control"]).toBe("no-store");
    await expect(page).toHaveURL(/\/account\?error=store-unavailable$/);
    await expect(page.getByText("We couldn’t check your session.")).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "We couldn’t check your session." })).toBeVisible();
    await expect(page.getByText(accountId)).toHaveCount(0);
    await expect(page.getByText("Account loaded")).toHaveCount(0);
    expect((await context.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);
    const after = await apiStats();
    expect(after.accountRequests).toBe(before.accountRequests);
    expect(after.authenticatedRequests).toBe(before.authenticatedRequests);
  } finally {
    await setSessionStoreAvailable(true);
  }

  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("You’re signed out")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await context.close();
});

test("store unavailability during sign-out clears local state and does not claim remote revocation", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAsFictionalCustomer(page);
  const before = await apiStats();
  const identityBefore = await identityStats();
  try {
    await setSessionStoreAvailable(false);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/signed-out\?unconfirmed=/);
    expect(new URL(page.url()).searchParams.get("unconfirmed")).toBe(
      "revocation,session,identity",
    );
    await expect(page.getByText("Signed out on this device")).toBeVisible();
    await expect(
      page.getByText(
        /remote token revocation, server session removal and identity provider sign-out could not be confirmed/i,
      ),
    ).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "Signed out on this device" })).toBeVisible();
    expect((await context.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);
    const after = await apiStats();
    expect(after.accountRequests).toBe(before.accountRequests);
    expect(after.authenticatedRequests).toBe(before.authenticatedRequests);
    const identityAfter = await identityStats();
    expect(identityAfter.revocations).toBe(identityBefore.revocations);
    expect(identityAfter.endSessionRequests).toBe(identityBefore.endSessionRequests);
  } finally {
    await setSessionStoreAvailable(true);
  }

  await page.goto("/account");
  await expect(page.getByText("You’re signed out")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await context.close();
});

test("sign-out reports a server-session removal failure accurately after revoking the token", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAsFictionalCustomer(page);
  const identityBefore = await identityStats();
  const sessionsBefore = await sessionRows();
  try {
    await withDatabaseConnection(sessionAdminUrl!, async (client) => {
      await client.query("REVOKE DELETE ON web.sessions FROM gym_web");
    });
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/signed-out\?state=session$/);
    await expect(page.getByText("Signed out on this device")).toBeVisible();
    await expect(
      page.getByText(/server session removal could not be confirmed/i),
    ).toBeVisible();
    await expect(page.getByText(/remote token revocation/i)).toHaveCount(0);
    await expect(page.getByText(/identity provider sign-out/i)).toHaveCount(0);
    expect((await context.cookies()).some((cookie) => cookie.name === "gym_session")).toBe(false);
    const identityAfter = await identityStats();
    expect(identityAfter.revocations - identityBefore.revocations).toBe(1);
    expect(identityAfter.endSessionRequests - identityBefore.endSessionRequests).toBe(1);
    expect(await sessionRows()).toBe(sessionsBefore);
  } finally {
    await withDatabaseConnection(sessionAdminUrl!, async (client) => {
      await client.query("GRANT DELETE ON web.sessions TO gym_web");
    });
    await clearSessions();
  }
  await context.close();
});

test("sign-out rejects missing or invalid origin and CSRF proof without changing the session", async ({
  page,
}) => {
  await signInAsFictionalCustomer(page);
  const before = await apiStats();
  const identityBefore = await identityStats();

  const invalidCsrf = await page.request.post("/auth/sign-out", {
    headers: { Origin: "http://127.0.0.1:3200" },
    form: { csrfToken: "invalid-fiction-token" },
  });
  expect(invalidCsrf.status()).toBe(403);
  const crossSite = await page.request.post("/auth/sign-out", {
    headers: { Origin: "https://attacker.example" },
    form: { csrfToken: "invalid-fiction-token" },
  });
  expect(crossSite.status()).toBe(403);
  const missingOrigin = await page.request.post("/auth/sign-out", {
    form: { csrfToken: "invalid-fiction-token" },
  });
  expect(missingOrigin.status()).toBe(403);

  await page.goto("/account");
  await expect(page.getByText(accountId)).toBeVisible();
  const after = await apiStats();
  expect(after.authenticatedRequests).toBeGreaterThanOrEqual(before.authenticatedRequests);
  const identityAfter = await identityStats();
  expect(identityAfter.revocations).toBe(identityBefore.revocations);
  expect(identityAfter.endSessionRequests).toBe(identityBefore.endSessionRequests);
});

test("denied, retry and protected placeholder states stay safe and accessible", async ({ page }) => {
  await signInAsFictionalCustomer(page);

  const beforeAdmin = await apiStats();
  for (const route of ["/admin", "/staff", "/trainer"]) {
    await page.goto(route);
    await expect(page.getByText("You don’t have access to this portal")).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "You don’t have access to this portal" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(page.getByText(accountId)).toHaveCount(0);
  }
  const afterAdmin = await apiStats();
  expect(afterAdmin.accountRequests).toBe(beforeAdmin.accountRequests);

  await setApiMode("deny");
  await page.goto("/account");
  await expect(page.getByText("You don’t have access to this account")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "You don’t have access to this account" })).toBeVisible();
  await expect(page.getByText("Reference:")).toBeVisible();
  await expect(page.getByText(accountId)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await setApiMode("error");
  await page.goto("/account");
  await expect(page.getByText("We couldn’t load your account.")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "We couldn’t load your account." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Try again" })).toBeVisible();
  await expect(page.getByText(accountId)).toHaveCount(0);

  await setApiMode("ok");
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("status")).toContainText("Account loaded");
  await expect(page.getByText(accountId)).toBeVisible();
});

test("a wrong API authentication produces a sign-in state and clears the server session", async ({
  page,
}) => {
  await signInAsFictionalCustomer(page);
  await setApiMode("unauthenticated");
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account\?reason=sign-in-required$/);
  await expect(page.getByText("You’re signed out")).toBeVisible();
  await expect(page.getByText(accountId)).toHaveCount(0);
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "gym_session")).toBe(false);
});
