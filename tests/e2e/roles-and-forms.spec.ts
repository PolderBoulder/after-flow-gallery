import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin, anonymousPage, OWNER_STATE } from "./helpers";
import { signIn } from "../../scripts/lib/supabase";

/** Role enforcement with real (temporary) accounts, public forms, i18n, analytics, cron, admin smoke. */
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const users: { id: string; email: string; password: string }[] = [];
async function makeUser(role: "photographer" | "viewer") {
  const email = `${role}-${run}@after-flow.test`;
  const password = randomBytes(15).toString("base64url");
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role } });
  if (error) throw error;
  const u = { id: data.user.id, email, password };
  users.push(u);
  return u;
}
let privEvent = { id: "", slug: "" };

test.beforeAll(async () => {
  const { data } = await admin().from("events")
    .insert({ title: `E2E private ${run}`, slug: `e2e-private-${run}`, status: "published", visibility: "private" }).select("id, slug").single();
  privEvent = data!;
});
test.afterAll(async () => {
  for (const u of users) await admin().auth.admin.deleteUser(u.id);
});

test("photographer: no settings access; uploads only to assigned events", async ({ browser }) => {
  const ph = await makeUser("photographer");
  const s = await signIn(ph.email, ph.password);
  const body = (eventId: string) => ({ eventId, files: [{ clientId: "1", name: "a.jpg", size: 100, type: "image/jpeg", hash: "a".repeat(64) }] });

  expect((await s.api("/api/uploads/prepare", body(privEvent.id))).status).toBe(403);
  await admin().from("gallery_access").insert({ event_id: privEvent.id, user_id: ph.id, access_level: "photographer" });
  const ok = await s.api<{ items: { status: string; photoId: string }[] }>("/api/uploads/prepare", body(privEvent.id));
  expect(ok.status).toBe(200);
  expect(ok.data.items[0].status).toBe("upload");
  await s.api("/api/uploads/cancel", { photoIds: [ok.data.items[0].photoId] });
  expect((await s.api("/api/admin/revalidate", {})).status).toBe(403); // admin-only

  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(ph.email);
  await page.getByLabel("Password").fill(ph.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin/);
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/forbidden/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/forbidden/);
  await ctx.close();
});

test("viewer: private gallery only with a grant; never the CMS", async ({ browser }) => {
  const v = await makeUser("viewer");
  await admin().from("photos").insert({
    event_id: privEvent.id, original_path: `${privEvent.id}/v.jpg`, status: "ready", is_published: true,
    mime_type: "image/jpeg", file_size: 1, content_hash: randomBytes(32).toString("hex"), width: 10, height: 10,
  });
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(v.email);
  await page.getByLabel("Password").fill(v.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/forbidden/);

  await page.goto(`/events/${privEvent.slug}`);
  await expect(page.getByText("Your account does not have access to this gallery.")).toBeVisible();
  expect((await page.request.get(`/api/gallery?event=${privEvent.slug}&offset=0`)).status()).toBeGreaterThanOrEqual(400);
  await admin().from("gallery_access").insert({ event_id: privEvent.id, user_id: v.id, access_level: "viewer" });
  await page.reload();
  await expect(page.getByText("Your account does not have access to this gallery.")).toHaveCount(0);
  await expect(page.getByText("1 photo", { exact: true })).toBeVisible();
  const api = await page.request.get(`/api/gallery?event=${privEvent.slug}&offset=0`);
  expect(api.status()).toBe(200);
  expect((await api.json()).total).toBe(1);
  await ctx.close();
});

test("contact form and photo-removal request are stored (with spam honeypot)", async ({ browser }) => {
  const p = await anonymousPage(browser);
  await p.goto("/contact");
  await p.getByLabel("Name").fill(`E2E ${run}`);
  await p.getByLabel("Email").fill("visitor@example.com");
  await p.getByLabel("Message").fill("Hello from the e2e test");
  await p.getByRole("button", { name: "Send message" }).click();
  await expect(p.getByText("Thanks — your message has been received.")).toBeVisible();
  const { data: msg } = await admin().from("contact_messages").select("id").eq("name", `E2E ${run}`);
  expect(msg).toHaveLength(1);

  await p.goto("/privacy?photo=https://example.com/events/x/photos/1");
  await expect(p.getByTestId("removal-reference")).toHaveValue("https://example.com/events/x/photos/1");
  await p.locator("#removal").getByLabel("Name").fill(`E2E ${run}`);
  await p.locator("#removal").getByLabel("Email").fill("visitor@example.com");
  await p.getByRole("button", { name: "Submit request" }).click();
  await expect(p.getByText("Your request has been received.", { exact: false })).toBeVisible();
  const { data: rr } = await admin().from("removal_requests").select("id").eq("name", `E2E ${run}`);
  expect(rr).toHaveLength(1);

  // Bots filling the hidden field get a fake success and nothing is stored.
  await p.goto("/contact");
  await p.getByLabel("Name").fill(`BOT ${run}`);
  await p.getByLabel("Email").fill("bot@example.com");
  await p.getByLabel("Message").fill("spam");
  await p.locator('input[name="website"]').evaluate((el: HTMLInputElement) => { el.value = "http://spam.example"; });
  await p.getByRole("button", { name: "Send message" }).click();
  await p.waitForTimeout(800);
  expect((await admin().from("contact_messages").select("id").eq("name", `BOT ${run}`)).data).toHaveLength(0);

  await admin().from("contact_messages").delete().eq("name", `E2E ${run}`);
  await admin().from("removal_requests").delete().eq("name", `E2E ${run}`);
});

test("language switch to Dutch persists", async ({ browser }) => {
  const p = await anonymousPage(browser);
  await p.goto("/about");
  await p.getByRole("button", { name: "Language: NL" }).click();
  await expect(p.locator("html")).toHaveAttribute("lang", "nl");
  await p.goto("/contact");
  await expect(p.getByRole("button", { name: "Verstuur bericht" })).toBeVisible();
});

test("cookieless analytics are recorded (no IP stored)", async ({ browser }) => {
  const since = new Date().toISOString();
  const p = await anonymousPage(browser);
  await p.goto("/events/sample-rooftop-sunset");
  await p.getByTestId("gallery-photo").first().click();
  await expect.poll(async () => (await admin().from("analytics_events").select("*").gte("created_at", since)).data?.length ?? 0, { timeout: 10_000 }).toBeGreaterThan(1);
  const { data } = await admin().from("analytics_events").select("*").gte("created_at", since).limit(5);
  expect(JSON.stringify(data)).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/); // no IP addresses
  expect((await p.context().cookies()).filter((c) => !c.name.startsWith("af_lang"))).toHaveLength(0); // no tracking cookies
});

test("retention cron runs with the secret", async ({ request }) => {
  const res = await request.get("/api/cron/cleanup", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(res.status()).toBe(200);
  expect(await res.json()).toBeTruthy();
});

test.describe("admin smoke", () => {
  test.use({ storageState: OWNER_STATE });
  test("every CMS page renders without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { data: ph } = await admin().from("photos").select("id").eq("status", "ready").limit(1).single();
    const { data: ev } = await admin().from("events").select("id").is("deleted_at", null).limit(1).single();
    for (const path of ["/admin", "/admin/events", "/admin/events/new", `/admin/events/${ev!.id}`, "/admin/albums", "/admin/photos",
      `/admin/photos/${ph!.id}`, "/admin/photos?status=trash", "/admin/upload", "/admin/featured", "/admin/categories", "/admin/tags", "/admin/photographers",
      "/admin/analytics", "/admin/users", "/admin/appearance", "/admin/settings", "/admin/storage", "/admin/privacy", "/account"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.getByText(/Application error|Something went wrong/i), path).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
});

