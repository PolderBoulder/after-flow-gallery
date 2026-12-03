import { expect, test } from "@playwright/test";

/** Uses seeded sample content (npm run seed:sample). */
test("mobile: swipe through the viewer", async ({ page }) => {
  await page.goto("/events/sample-rooftop-sunset");
  await page.getByTestId("gallery-photo").first().click();
  const stage = page.getByTestId("lightbox-stage");
  await expect(page.getByTestId("lightbox-counter")).toHaveText(/^1 \//);
  const box = (await stage.boundingBox())!;
  const y = box.y + box.height / 2;
  // Pointer-event swipe (the viewer uses pointer events, which cover touch).
  await stage.dispatchEvent("pointerdown", { clientX: box.x + box.width * 0.8, clientY: y, pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true });
  await stage.dispatchEvent("pointermove", { clientX: box.x + box.width * 0.5, clientY: y, pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true });
  await stage.dispatchEvent("pointermove", { clientX: box.x + box.width * 0.15, clientY: y, pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true });
  await stage.dispatchEvent("pointerup", { clientX: box.x + box.width * 0.15, clientY: y, pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true });
  await expect(page.getByTestId("lightbox-counter")).toHaveText(/^2 \//);
  await page.getByTestId("lightbox-close").click();
  await expect(page.getByTestId("lightbox")).toHaveCount(0);
});

test("mobile: menu and pages render without horizontal overflow", async ({ page }) => {
  for (const path of ["/", "/events", "/events/sample-warehouse-session", "/about", "/contact", "/privacy", "/search?q=sample"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("slideshow layout: one photo at a time, navigable, opens fullscreen", async ({ page }) => {
  await page.goto("/events/sample-winter-gala");
  await page.getByRole("button", { name: "Slideshow", exact: true }).click();
  await expect(page.getByTestId("slideshow")).toBeVisible();
  await expect(page.getByTestId("slideshow-counter")).toHaveText(/^1 \//);
  await page.getByRole("button", { name: "Next photo" }).first().click();
  await expect(page.getByTestId("slideshow-counter")).toHaveText(/^2 \//);
  await page.getByTestId("gallery-photo").click();
  await expect(page.getByTestId("lightbox-counter")).toHaveText(/^2 \//);
});
