import { expect, test } from "@playwright/test";
import { admin, anonymousPage, imageFiles, OWNER_STATE } from "./helpers";
import { signIn } from "../../scripts/lib/supabase";
import { makeSampleJpeg } from "../../scripts/lib/images";
import { uploadFiles } from "../../scripts/lib/upload";

/**
 * Acceptance scenarios not covered by admin-workflow.spec.ts:
 * AT-10 retry, AT-26 interruption, AT-13 no redeploy, AT-25 pagination, AT-14 unpublished photo,
 * AT-21 delete photos, AT-19 sharing, AT-23 logout persistence.
 */
test.use({ storageState: OWNER_STATE });
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
async function newEvent(suffix: string, status: "draft" | "published" = "draft") {
  const { data, error } = await admin().from("events")
    .insert({ title: `E2E ${suffix} ${run}`, slug: `e2e-${suffix}-${run}`, status, visibility: "public", published_at: status === "published" ? new Date().toISOString() : null })
    .select("id, slug").single();
  if (error) throw error;
  return data;
}
const readyCount = async (eventId: string) =>
  (await admin().from("photos").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("status", "ready").is("deleted_at", null)).count;

test("AT-10: failed uploads can be retried", async ({ page }) => {
  const ev = await newEvent("retry");
  await page.route("**/api/uploads/complete", (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"Simulated processing outage"}' }));
  await page.goto(`/admin/upload?event=${ev.id}`);
  await page.getByTestId("upload-input").setInputFiles(await imageFiles(3, 7_000_000 + (Date.now() % 100_000)));
  await expect(page.getByTestId("retry-all")).toContainText("3", { timeout: 60_000 });
  expect(await readyCount(ev.id)).toBe(0);
  await page.unroute("**/api/uploads/complete");
  await page.getByTestId("retry-all").click();
  await expect.poll(() => readyCount(ev.id), { timeout: 60_000 }).toBe(3);
  await expect(page.getByTestId("retry-all")).toHaveCount(0);
});

test("AT-26: upload interruption (network drop) is handled and recoverable", async ({ page, context }) => {
  const ev = await newEvent("offline");
  await page.goto(`/admin/upload?event=${ev.id}`);
  const files = await Promise.all(Array.from({ length: 8 }, async (_, i) => ({
    name: `big-${i}.jpg`, mimeType: "image/jpeg",
    buffer: await makeSampleJpeg(8_000_000 + (Date.now() % 100_000) + i, { width: 3600, height: 2400, quality: 95, label: "NET" }),
  })));
  await page.getByTestId("upload-input").setInputFiles(files);
  await page.waitForTimeout(300);
  await context.setOffline(true);
  await page.waitForTimeout(4000);
  await context.setOffline(false);
  // Either TUS resumed on its own, or items are marked failed and can be retried — never stuck, never corrupt.
  await expect.poll(async () => {
    const retry = page.getByTestId("retry-all");
    if (await retry.isVisible().catch(() => false)) await retry.click();
    return readyCount(ev.id);
  }, { timeout: 120_000, intervals: [2000] }).toBe(8);
  const { data } = await admin().from("photos").select("status").eq("event_id", ev.id);
  expect((data ?? []).every((p) => p.status === "ready")).toBe(true); // no orphaned/half rows
});

let pag = { id: "", slug: "" };
test("AT-13 + AT-25: photos added to a live event appear without redeploy; large galleries paginate", async ({ browser }) => {
  pag = await newEvent("pagination", "published");
  const p = await anonymousPage(browser);
  await p.goto(`/events/${pag.slug}`);
  await expect(p.getByTestId("gallery-photo")).toHaveCount(0);

  const s = await signIn(process.env.E2E_OWNER_EMAIL!, process.env.E2E_OWNER_PASSWORD!);
  const files = await Promise.all(Array.from({ length: 60 }, async (_, i) => ({ name: `e2e-pag-${i}.jpg`, data: await makeSampleJpeg(9_000_000 + (Date.now() % 100_000) * 100 + i, { width: 900, height: i % 3 ? 600 : 1200, label: "PAGE" }) })));
  const { results } = await uploadFiles(s, pag.id, files, { concurrency: 6 });
  expect(results.filter((r) => r.status === "done")).toHaveLength(60);

  await p.reload();
  await expect(p.getByTestId("gallery-photo")).toHaveCount(48); // first page only (Settings → gallery page size)
  await p.getByTestId("gallery-photo").last().scrollIntoViewIfNeeded();
  await p.mouse.wheel(0, 20000);
  await expect(p.getByTestId("gallery-photo")).toHaveCount(60, { timeout: 20_000 });
  const lazy = await p.locator('[data-testid="gallery-photo"] img[loading="lazy"]').count();
  expect(lazy).toBeGreaterThan(30);
});

test("AT-14 + AT-21: unpublished photos are inaccessible; deleted photos disappear", async ({ page, browser }) => {
  const { data: photos } = await admin().from("photos").select("id, original_filename").eq("event_id", pag.id).order("original_filename");
  const [hide, del] = photos!;
  await page.goto(`/admin/photos?event=${pag.id}`);
  await page.getByLabel(`Select ${hide.original_filename}`, { exact: true }).click();
  await page.getByRole("button", { name: "Unpublish", exact: true }).click();
  await expect.poll(async () => (await admin().from("photos").select("is_published").eq("id", hide.id).single()).data?.is_published).toBe(false);

  page.on("dialog", (d) => d.accept());
  await page.goto(`/admin/photos?event=${pag.id}`);
  await page.getByLabel(`Select ${del.original_filename}`, { exact: true }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click(); // moves to trash (confirm dialog)
  await expect.poll(async () => (await admin().from("photos").select("deleted_at").eq("id", del.id).single()).data?.deleted_at).not.toBeNull();

  const p = await anonymousPage(browser);
  await p.goto(`/events/${pag.slug}/photos/${hide.id}`);
  await expect(p.getByTestId("lightbox")).toHaveCount(0); // deep link to unpublished photo does not open it
  expect([403, 404]).toContain((await p.request.get(`/api/download/photo/${hide.id}`, { maxRedirects: 0 })).status());
  expect([403, 404]).toContain((await p.request.get(`/api/download/photo/${del.id}`, { maxRedirects: 0 })).status());
  const api = await (await p.request.get(`/api/gallery?event=${pag.slug}&offset=0&limit=100`)).json();
  const ids = JSON.stringify(api);
  expect(ids).not.toContain(hide.id);
  expect(ids).not.toContain(del.id);
  expect((await admin().from("events").select("published_photo_count").eq("id", pag.id).single()).data?.published_photo_count).toBe(58);
});

test("AT-19: visitors can share a gallery (copy link, WhatsApp, email, QR, OG)", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, permissions: ["clipboard-read", "clipboard-write"] });
  const p = await ctx.newPage();
  await p.goto(`/events/${pag.slug}`);
  await p.getByRole("button", { name: "Share" }).first().click();
  await p.getByRole("menuitem", { name: /copy/i }).click();
  expect(await p.evaluate(() => navigator.clipboard.readText())).toContain(`/events/${pag.slug}`);
  if (!(await p.getByRole("menuitem", { name: /whatsapp/i }).isVisible())) await p.getByRole("button", { name: "Share" }).first().click();
  expect(decodeURIComponent((await p.getByRole("menuitem", { name: /whatsapp/i }).getAttribute("href"))!)).toContain(`/events/${pag.slug}`);
  expect(await p.getByRole("menuitem", { name: /email/i }).getAttribute("href")).toMatch(/^mailto:/);
  const qr = await p.request.get(`/api/qr?path=${encodeURIComponent(`/events/${pag.slug}`)}`);
  expect(qr.status()).toBe(200);
  expect(qr.headers()["content-type"]).toMatch(/image\//);
  expect(await p.locator('meta[property="og:title"]').getAttribute("content")).toContain(`E2E pagination ${run}`);
  await ctx.close();
});

test("AT-23: data persists across refresh, sign-out and sign-in", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  const login = async () => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(process.env.E2E_OWNER_EMAIL!);
    await page.getByLabel("Password").fill(process.env.E2E_OWNER_PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin/);
  };
  await login();
  await page.goto("/admin/events");
  await expect(page.getByText(`E2E pagination ${run}`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/admin/events");
  await expect(page).toHaveURL(/\/login/);
  await login();
  await page.goto("/admin/events");
  await expect(page.getByText(`E2E pagination ${run}`)).toBeVisible();
  await page.reload();
  await expect(page.getByText(`E2E pagination ${run}`)).toBeVisible();
  await ctx.close();
});
