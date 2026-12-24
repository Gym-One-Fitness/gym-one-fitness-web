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
    await expect(page.getByRole("link", { name: `Open ${portal.title} portal` })).toHaveAttribute(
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
    await expect(page.locator("form")).toHaveCount(0);
  });
}

test("the back link returns from a portal to the directory", async ({ page }) => {
  await page.goto("/staff");
  await page.getByRole("link", { name: "Back to portal directory" }).click();

  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Gym One Fitness web portal shell" }),
  ).toBeVisible();
});

test("an unknown route shows the not-found state and returns to the directory", async ({
  page,
}) => {
  const response = await page.goto("/unknown-route");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to portal directory" }).click();

  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Gym One Fitness web portal shell" }),
  ).toBeVisible();
});
