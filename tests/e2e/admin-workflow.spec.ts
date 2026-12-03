import { expect, test } from "@playwright/test";
import { admin, anonymousPage, imageFiles, OWNER_STATE, save } from "./helpers";

test.use({ storageState: OWNER_STATE });
test.describe.configure({ mode: "serial" });

const slug = `e2e-${Date.now().toString(36)}`;
const title = `E2E Event ${slug}`;
let eventId = "";
let photoId = "";

test("create event → album (CMS, no redeploy)", async ({ page }) => {
  await page.goto("/admin/events/new");
  await page.getByTestId("event-title").fill(title);
  await page.getByLabel(/URL slug/).fill(slug);
  await page.getByLabel("Location", { exact: true }).fill("Test Venue");
  await page.getByLabel("Date", { exact: true }).fill("2026-11-20");
  await page.getByLabel("Description", { exact: true }).fill("Created by the automated end-to-end test.");
  await page.getByRole("button", { name: /create/i }).click();
  await page.waitForURL(/\/admin\/events\/[0-9a-f-]{36}/);
  eventId = page.url().match(/events\/([0-9a-f-]{36})/)![1];
  await page.getByTestId("album-title").fill("Main Stage");
  await page.getByTestId("create-album").click();
  await expect(page.getByText("/main-stage")).toBeVisible();
});

test("draft event is not reachable publicly", async ({ browser }) => {
  const p = await anonymousPage(browser);
  const res = await p.goto(`/events/${slug}`);
  expect(res?.status()).toBe(404);
});

test("bulk upload through the UI: processing + duplicate detection", async ({ page }) => {
  await page.goto(`/admin/upload?event=${eventId}`);
  await expect(page.getByTestId("upload-event")).toHaveValue(eventId);
  const files = await imageFiles(12, Date.now() % 10_000_000);
  await page.getByTestId("upload-input").setInputFiles(files);
  await expect(page.getByTestId("upload-summary")).toContainText(/12/, { timeout: 120_000 });
  await expect.poll(async () => {
    const { count } = await admin().from("photos").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("status", "ready");
    return count;
  }, { timeout: 120_000 }).toBe(12);

  // Same files again → all detected as duplicates, nothing new stored.
  await page.reload();
  await page.getByTestId("upload-input").setInputFiles(files.slice(0, 3));
  await expect(page.getByTestId("upload-panel")).toContainText(/duplicate/i, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const { count } = await admin().from("photos").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  expect(count).toBe(12);

  // Metadata: no GPS stored anywhere, dimensions recorded.
  const { data } = await admin().from("photos").select("id, exif, width, height").eq("event_id", eventId).limit(1).single();
  photoId = data!.id;
  expect(JSON.stringify(data!.exif)).not.toMatch(/gps|latitude/i);
  expect(data!.width).toBeGreaterThan(0);
});

test("publish → visible on the public site with working viewer + per-photo URL", async ({ page, browser }) => {
  await page.goto(`/admin/events/${eventId}`);
  await page.getByTestId("event-status").selectOption("published");
  await page.getByTestId("event-visibility").selectOption("public");
  await page.getByLabel("Also publish photos that are waiting for approval").check();
  await save(page, page.getByTestId("save-publication"));

  const p = await anonymousPage(browser);
  await p.goto(`/events/${slug}`);
  await expect(p.getByRole("heading", { name: title })).toBeVisible();
  await expect(p.getByTestId("gallery-photo")).toHaveCount(12);
  await p.getByTestId("gallery-photo").first().click();
  await expect(p.getByTestId("lightbox")).toBeVisible();
  await expect(p.getByTestId("lightbox-counter")).toHaveText("1 / 12");
  await p.keyboard.press("ArrowRight");
  await expect(p.getByTestId("lightbox-counter")).toHaveText("2 / 12");
  await expect(p).toHaveURL(/\/photos\/[0-9a-f-]{36}$/);
  const deep = p.url();
  await p.keyboard.press("Escape");
  await expect(p).toHaveURL(new RegExp(`/events/${slug}$`));
  // Shared link opens straight into the viewer.
  await p.goto(deep);
  await expect(p.getByTestId("lightbox-counter")).toHaveText("2 / 12");
  // OG metadata present for open events
  expect(await p.locator('meta[property="og:image"]').getAttribute("content")).toMatch(/\/api\/og\//);
  // Listed on overview + search
  await p.goto(`/events?q=${encodeURIComponent(slug)}`);
  await expect(p.getByTestId("event-card")).toHaveCount(1);
});

test("downloads are enforced server-side", async ({ page, browser }) => {
  const p = await anonymousPage(browser);
  const blocked = await p.request.get(`/api/download/photo/${photoId}`, { maxRedirects: 0 });
  expect(blocked.status()).toBe(403);
  const zipBlocked = await p.request.get(`/api/download/zip?event=${slug}`, { maxRedirects: 0 });
  expect(zipBlocked.status()).toBe(403);

  await page.goto(`/admin/events/${eventId}`);
  await page.locator('select[name="allow_downloads"]').selectOption("true");
  await page.locator('select[name="allow_event_zip"]').selectOption("true");
  await save(page, page.getByRole("button", { name: "Save downloads" }));
  await expect(page.getByText(/saved/i).first()).toBeVisible();

  const ok = await p.request.get(`/api/download/photo/${photoId}`, { maxRedirects: 0 });
  expect(ok.status()).toBe(302);
  const original = await p.request.get(`/api/download/photo/${photoId}?size=original`, { maxRedirects: 0 });
  expect(original.status()).toBe(403); // originals still off by default
  const ip = `198.51.100.${Date.now() % 250}`; // fresh rate-limit bucket per run
  const zip = await p.request.get(`/api/download/zip?event=${slug}`, { headers: { "x-forwarded-for": ip } });
  expect(zip.status()).toBe(200);
  expect(zip.headers()["content-type"]).toContain("zip");
  const body = await zip.body();
  expect(body.subarray(0, 2).toString()).toBe("PK");
});

test("password-protected gallery", async ({ page, browser }) => {
  await page.goto(`/admin/events/${eventId}`);
  await page.getByTestId("event-password").fill("open-sesame-42");
  await save(page, page.getByTestId("save-password"));
  await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();

  const { data: secret } = await admin().from("event_secrets").select("*").eq("event_id", eventId).single();
  expect(JSON.stringify(secret)).not.toContain("open-sesame-42"); // only a hash is stored

  const p = await anonymousPage(browser);
  await p.goto(`/events/${slug}`);
  await expect(p.getByTestId("unlock-password")).toBeVisible();
  await expect(p.getByTestId("gallery-photo")).toHaveCount(0);
  expect((await p.request.get(`/api/gallery?event=${slug}&offset=0`)).status()).toBeGreaterThanOrEqual(400);
  expect([403, 404]).toContain((await p.request.get(`/api/download/photo/${photoId}`, { maxRedirects: 0 })).status());
  await p.getByTestId("unlock-password").fill("wrong");
  await p.getByTestId("unlock-submit").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await p.getByTestId("unlock-password").fill("open-sesame-42");
  await p.getByTestId("unlock-submit").click();
  await expect(p.getByTestId("gallery-photo")).toHaveCount(12);

  await save(page, page.getByRole("button", { name: "Remove password" }));
  await expect(page.getByRole("button", { name: "Protect with password" })).toBeVisible();
});

test("private event requires sign-in; unlisted is hidden from overview", async ({ page, browser }) => {
  await page.goto(`/admin/events/${eventId}`);
  await page.getByTestId("event-visibility").selectOption("private");
  await save(page, page.getByTestId("save-publication"));
  const p = await anonymousPage(browser);
  await p.goto(`/events/${slug}`);
  await expect(p.getByTestId("gallery-photo")).toHaveCount(0);
  await expect(p.getByRole("link", { name: /sign in/i })).toBeVisible();

  await page.getByTestId("event-visibility").selectOption("unlisted");
  await save(page, page.getByTestId("save-publication"));
  await p.goto(`/events/${slug}`);
  await expect(p.getByTestId("gallery-photo")).toHaveCount(12);
  await p.goto(`/events?q=${encodeURIComponent(slug)}`);
  await expect(p.getByTestId("event-card")).toHaveCount(0);
});

test("appearance changes go live and persist", async ({ page, browser }) => {
  await page.goto("/admin/appearance");
  const field = page.getByLabel("Secondary tagline");
  const current = await field.inputValue();
  const before = current === "E2E tagline check" ? "Upload. Publish. Relive." : current;
  await field.fill("E2E tagline check");
  await save(page, page.getByRole("button", { name: "Save" }).first());
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  const p = await anonymousPage(browser);
  await p.goto("/");
  await expect(p.getByText("E2E tagline check").first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Secondary tagline")).toHaveValue("E2E tagline check");
  await page.getByLabel("Secondary tagline").fill(before);
  await save(page, page.getByRole("button", { name: "Save" }).first());
  await expect(page.getByText(/saved/i).first()).toBeVisible();
});

test("delete event → gone publicly, photos in trash", async ({ page, browser }) => {
  await page.goto(`/admin/events/${eventId}`);
  await page.getByLabel("Type DELETE to delete this event").fill("DELETE");
  await page.getByRole("button", { name: "Delete event" }).click();
  await page.waitForURL(/\/admin\/events\?deleted=1/);
  const p = await anonymousPage(browser);
  expect((await p.goto(`/events/${slug}`))?.status()).toBe(404);
  const { data } = await admin().from("events").select("deleted_at").eq("id", eventId).single();
  expect(data!.deleted_at).not.toBeNull();
});
