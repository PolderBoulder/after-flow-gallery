import { expect, test as setup } from "@playwright/test";
import { OWNER_STATE } from "./helpers";
import { cleanupE2E } from "./global-cleanup";

setup("remove leftovers from earlier e2e runs", async () => {
  await cleanupE2E();
});

setup("owner can sign in (real Supabase Auth)", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/); // unauthenticated → redirected
  await page.getByLabel("Email").fill(process.env.E2E_OWNER_EMAIL!);
  await page.getByLabel("Password").fill("definitely-wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").or(page.getByText(/invalid/i)).first()).toBeVisible();
  await page.getByLabel("Password").fill(process.env.E2E_OWNER_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin/);
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.context().storageState({ path: OWNER_STATE });
});
