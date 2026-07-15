import { expect, test, type Page } from "@playwright/test";

async function openMobileMenuIfNeeded(page: Page) {
  const menuButton = page.getByRole("button", { name: "Open menu" });
  if (await menuButton.isVisible()) {
    await menuButton.click();
  }
}

test.describe("GXT Steel Hub public journey", () => {
  test("Home to product detail to RFQ submission", async ({ page }) => {
    await page.route("**/api/contact", async (route) => {
      const requestBody = route.request().postDataBuffer()?.toString("utf8") || "";
      expect(requestBody).toContain("privacyConsent");
      expect(requestBody).toContain("accepted");
      expect(requestBody).toContain("logo.png");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, data: { id: 1, notificationSent: false } }),
      });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await openMobileMenuIfNeeded(page);
    const navigation = page.getByRole("navigation");
    await navigation.getByRole("link", { name: "Products", exact: true }).click();
    await expect(page).toHaveURL(/\/products$/);

    const productLinks = page.locator('main a[href^="/products/"]');
    const productCount = await productLinks.count();
    expect(productCount).toBeGreaterThan(0);
    await productLinks.nth(0).click();
    await expect(page).toHaveURL(/\/products\/.+/);
    await expect(page.getByText("Price on Request", { exact: true })).toBeVisible();

    await openMobileMenuIfNeeded(page);
    await navigation.getByRole("link", { name: "Contact / RFQ", exact: true }).click();
    await expect(page).toHaveURL(/\/contact$/);

    await page.getByLabel("Name *").fill("Export Buyer");
    await page.getByLabel("Email *").fill("buyer@example.com");
    await page.getByLabel("Phone *").fill("+44 20 7946 0958");
    await page.getByLabel("Company").fill("Example Import Ltd");
    await page.getByLabel("Product of Interest").fill("Hot Rolled Steel Strip");
    await page.getByLabel("Estimated Quantity").fill("100 tons");
    await page
      .getByLabel("Detailed Requirements")
      .fill("Please quote CFR Felixstowe with export packing and mill certificates.");
    await page.locator('input[type="file"]').setInputFiles("public/logo.png");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Send Inquiry" }).click();

    await expect(page.getByRole("heading", { name: "Inquiry Submitted" })).toBeVisible();
  });

  test("Privacy and 404 pages are public and English", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy Policy", level: 1 })).toBeVisible();

    await page.goto("/this-page-does-not-exist");
    await expect(page.getByRole("heading", { name: "Page Not Found", level: 1 })).toBeVisible();
    await expect(page.getByTestId("back-to-home")).toBeVisible();
  });
});
