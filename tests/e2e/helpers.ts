import { createClient } from "@supabase/supabase-js";
import type { Browser, Page } from "@playwright/test";
import { makeSampleJpeg } from "../../scripts/lib/images";

export const OWNER_STATE = "test-results/.auth/owner.json";
export const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
export const anon = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

export async function imageFiles(count: number, seedBase: number) {
  return Promise.all(Array.from({ length: count }, async (_, i) => ({
    name: `e2e-${seedBase + i}.jpg`, mimeType: "image/jpeg", buffer: await makeSampleJpeg(seedBase + i, { width: 1200, height: 800, label: "E2E" }),
  })));
}

/** A visitor with no cookies at all. */
export async function anonymousPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  return ctx.newPage();
}

/** Click a server-action submit button and wait until the action's POST has completed. */
export async function save(page: Page, button: ReturnType<Page["getByRole"]>) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined),
    button.click(),
  ]);
}
