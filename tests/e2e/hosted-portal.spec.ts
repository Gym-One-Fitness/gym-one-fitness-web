import { expect, test, type Page } from "@playwright/test";

const expectedAccountId = "01a27100-0000-7000-8000-000000000001";
const username = process.env.WEB_TEST_USERNAME;
const password = process.env.WEB_TEST_PASSWORD;
if (!username || !password) {
  throw new Error("WEB_TEST_USERNAME and WEB_TEST_PASSWORD are required for hosted checks.");
}
const hostedUsername = username;
const hostedPassword = password;

function currentPathname(page: Page) {
  return new URL(page.url()).pathname;
}

async function waitForAccount(page: Page) {
  await expect.poll(() => currentPathname(page), { timeout: 30_000 }).toBe("/account");
  await expect(page.getByText("Account loaded")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(expectedAccountId)).toBeVisible();
}

async function signInAsFictionalCustomer(page: Page) {
  await page.goto("/account");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  const usernameField = page.getByLabel(/username/i);
  await expect
    .poll(async () => (await usernameField.count()) > 0 || (await page.getByLabel(/password/i).count()) > 0, {
      timeout: 30_000,
    })
    .toBe(true);
  if ((await usernameField.count()) > 0) {
    await usernameField.fill(hostedUsername);
  }
  await page.getByLabel(/password/i).fill(hostedPassword);
  await page.getByRole("button", { name: /sign in/i }).click();
  await waitForAccount(page);
}

test("signed-out private portal routes disclose no private content", async ({ page }) => {
  for (const route of ["/account", "/admin", "/staff", "/trainer"]) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByText("You’re signed out")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(expectedAccountId);
    await expect(page.getByText("Account loaded")).toHaveCount(0);
    await expect(page.getByText("You don’t have access to this portal")).toHaveCount(0);
  }
});

test("real OIDC sign-in displays only the fictional account ID with no-store", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  const accountResponsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/account" && response.request().isNavigationRequest(),
  );
  const usernameField = page.getByLabel(/username/i);
  await expect
    .poll(async () => (await usernameField.count()) > 0 || (await page.getByLabel(/password/i).count()) > 0, {
      timeout: 30_000,
    })
    .toBe(true);
  if ((await usernameField.count()) > 0) {
    await usernameField.fill(hostedUsername);
  }
  await page.getByLabel(/password/i).fill(hostedPassword);
  await page.getByRole("button", { name: /sign in/i }).click();
  const accountResponse = await accountResponsePromise;
  expect(accountResponse.status()).toBe(200);
  expect(accountResponse.headers()["cache-control"]).toContain("no-store");
  await waitForAccount(page);

  const baseHost = new URL(process.env.WEB_TEST_BASE_URL ?? page.url()).hostname;
  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === "gym_session");
  expect(session).toBeDefined();
  expect(session?.httpOnly).toBe(true);
  expect(session?.secure).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  expect(session?.path).toBe("/");
  expect(session?.domain).toBe(baseHost);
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
  expect(browserState.cookie === "").toBe(true);

  const html = await page.content();
  expect(html).toContain(expectedAccountId);
  const forbidden = [
    ["access token marker", "access_token"],
    ["refresh token marker", "refresh_token"],
    ["id token marker", "id_token"],
    ["client secret variable name", "OIDC_CLIENT_SECRET"],
    ["session key variable name", "SESSION_KEY"],
    ["session database variable name", "SESSION_DATABASE_URL"],
    ["session cookie value", sessionValue],
  ] as const;
  for (const [label, marker] of forbidden) {
    expect(html.includes(marker), `HTML must not expose the ${label}.`).toBe(false);
  }
});

test("the signed-in Customer receives a generic denial for /admin", async ({ page }) => {
  await signInAsFictionalCustomer(page);
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["cache-control"]).toContain("no-store");
  await expect(page.getByText("You don’t have access to this portal")).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "You don’t have access to this portal" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(expectedAccountId);
  await expect(page.getByText("Planned areas")).toHaveCount(0);
});
