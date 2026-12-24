import { expect, test } from "@playwright/test";

const portals = [
  { path: "/account", title: "Customer account" },
  { path: "/trainer", title: "Trainer portal" },
  { path: "/staff", title: "Staff portal" },
  { path: "/admin", title: "Administration portal" },
] as const;

test("the portal directory links to all four placeholder portals", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "Gym One Fitness web portal shell" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
    "href",
    "#main-content",
  );
  await expect(page.locator("form")).toHaveCount(0);
  for (const portal of portals) {
    await expect(page.getByRole("link", { name: `Open ${portal.title}` })).toHaveAttribute(
      "href",
      portal.path,
    );
  }
});

for (const portal of portals) {
  test(`direct navigation to ${portal.path} renders its layout and placeholder`, async ({
    page,
  }) => {
    const response = await page.goto(portal.path);

    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: portal.title })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Planned areas" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to portal directory" })).toHaveAttribute(
      "href",
      "/",
    );
    await expect(page.locator("form")).toHaveCount(portal.path === "/account" ? 1 : 0);
  });
}

test("the back link returns from a portal and restores focus to its directory trigger", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Open Administration portal" }).click();
  await expect(page).toHaveURL("/admin");
  await page.getByRole("link", { name: "Back to portal directory" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Open Administration portal" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Open Administration portal" })).toHaveCSS(
    "outline-style",
    "solid",
  );
});

test("browser Back restores focus to the originating portal trigger", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Open Customer account" }).click();
  await expect(page).toHaveURL("/account");
  await page.goBack();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Open Customer account" })).toBeFocused();
});

test("unknown routes show the not-found state and return to the directory", async ({ page }) => {
  for (const unknown of ["/unknown-route", "/staff/unknown-route"]) {
    const response = await page.goto(unknown);

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Back to portal directory" }).click();
    await expect(page).toHaveURL("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Gym One Fitness web portal shell" }),
    ).toBeFocused();
  }
});

test("keyboard-only navigation uses the skip link and moves focus to the destination heading", async ({
  page,
}) => {
  await page.goto("/");

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("outline-style", "solid");
  await expect(skip).toHaveCSS("outline-width", "3px");
  await expect(skip).toHaveCSS("outline-offset", "3px");

  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  await page.keyboard.press("Tab");
  const openAccount = page.getByRole("link", { name: "Open Customer account" });
  await expect(openAccount).toBeFocused();
  await expect(openAccount).toHaveCSS("outline-color", "rgb(23, 84, 189)");
  await expect(openAccount).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/account");
  const accountHeading = page.getByRole("heading", { level: 1, name: "Customer account" });
  await expect(accountHeading).toBeFocused();
  await expect(accountHeading).toHaveCSS("outline-style", "solid");
  await expect(accountHeading).toHaveCSS("outline-width", "3px");
});

test("portal navigation is keyboard reachable and marks the current destination", async ({
  page,
}) => {
  await page.goto("/staff");
  const nav = page.getByRole("navigation", { name: "Portal navigation" });
  const staffLink = nav.getByRole("link", { name: "Staff portal" });
  await expect(staffLink).toHaveAttribute("aria-current", "page");

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Gym One Fitness" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Customer account" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Trainer portal" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(staffLink).toBeFocused();
  await expect(staffLink).toHaveCSS("outline-style", "solid");
  await expect(staffLink).toHaveCSS("outline-width", "3px");
});

test("the fictional form announces validation errors, keeps values and retry moves focus", async ({
  page,
}) => {
  const writeRequests: string[] = [];
  page.on("request", (request) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) {
      writeRequests.push(request.url());
    }
  });

  await page.goto("/account");
  const email = page.getByLabel("Email address");
  const submit = page.getByRole("button", { name: "Preview sign-in" });

  await submit.click();
  await expect(page.getByText("Enter your email address")).toBeVisible();
  await expect(page.getByText("Enter your email address")).toHaveAttribute("role", "alert");
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");

  await email.fill("not-an-email");
  await submit.click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(email).toHaveValue("not-an-email");
  await expect(email).toBeFocused();

  await email.fill("member@example.test");
  await submit.click();
  await expect(page.getByText("Preview complete")).toBeVisible();
  await expect(page.getByText(/No sign-in request was sent/i)).toBeVisible();
  expect(writeRequests).toEqual([]);

  await expect(page.getByRole("alert").filter({ hasText: "We couldn’t load the preview." })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("#retry-preview-result")).toBeFocused();
  await expect(page.locator("#retry-preview-result")).toHaveCSS("outline-style", "solid");
  await expect(page.getByText("Preview loaded")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("light and dark appearance uses contrast tokens with a visible focus ring", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");

  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 248, 249)");
  await expect(page.locator("body")).toHaveCSS("color", "rgb(20, 37, 45)");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toHaveCSS("outline-color", "rgb(23, 84, 189)");
  await expect(skip).toHaveCSS("outline-width", "3px");
  await expect(skip).toHaveCSS("outline-offset", "3px");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(13, 23, 28)");
  await expect(page.locator("body")).toHaveCSS("color", "rgb(246, 250, 251)");
  await expect(skip).toHaveCSS("outline-color", "rgb(250, 202, 99)");
  await expect(skip).toHaveCSS("outline-width", "3px");
});

test("320px layouts at 200% text size reflow without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });

  for (const route of ["/", "/account", "/trainer", "/staff", "/admin"]) {
    await page.goto(route);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect(page.locator("#main-heading")).toBeVisible();

    const layout = await page.evaluate(() => {
      const targets = Array.from(document.querySelectorAll("a, button, input, textarea, select"))
        .filter((element) => !element.classList.contains("sr-only"))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            name:
              element.getAttribute("aria-label") || element.textContent?.trim() || element.tagName,
            width: rect.width,
            height: rect.height,
          };
        })
        .filter((target) => target.width > 2 && target.height > 2);

      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        targets,
      };
    });

    expect(layout.scrollWidth, `${route} horizontal overflow`).toBeLessThanOrEqual(
      layout.clientWidth,
    );
    expect(layout.targets.length).toBeGreaterThan(0);
    for (const target of layout.targets) {
      expect(target.width, `${route} ${target.name} width`).toBeGreaterThanOrEqual(48);
      expect(target.height, `${route} ${target.name} height`).toBeGreaterThanOrEqual(48);
    }
  }

  await page.evaluate(() => {
    sessionStorage.clear();
  });
  await page.goto("/account");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const retryBox = await page.getByRole("button", { name: "Try again" }).boundingBox();
  expect(retryBox).not.toBeNull();
  expect(retryBox!.width).toBeGreaterThan(120);
  expect(retryBox!.height).toBeLessThan(180);

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  const skipBox = await skip.boundingBox();
  expect(skipBox).not.toBeNull();
  expect(skipBox!.x - 6).toBeGreaterThanOrEqual(0);
  expect(skipBox!.x + skipBox!.width + 6).toBeLessThanOrEqual(320);
  expect(skipBox!.y - 6).toBeGreaterThanOrEqual(0);
});
