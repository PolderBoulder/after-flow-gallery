import { expect, test } from "@playwright/test";
import { admin, anon } from "./helpers";

/** Database / storage permissions checked with the PUBLIC (anon) key, exactly as a browser attacker would. */
test.describe("RLS and storage permissions", () => {
  let draftId = "";
  let draftPhoto = "";
  test.beforeAll(async () => {
    const db = admin();
    const { data: ev } = await db.from("events").insert({ title: "RLS draft", slug: `rls-${Date.now()}`, status: "draft" }).select("id").single();
    draftId = ev!.id;
    const { data: ph } = await db.from("photos").insert({ event_id: draftId, original_path: `${draftId}/x.jpg`, status: "ready", is_published: true, mime_type: "image/jpeg", file_size: 4, content_hash: "f".repeat(63) + "0" }).select("id").single();
    draftPhoto = ph!.id;
    await db.storage.from("originals").upload(`${draftId}/x.jpg`, Buffer.from([0xff, 0xd8, 0xff, 0xe0]), { contentType: "image/jpeg" });
  });
  test.afterAll(async () => {
    const db = admin();
    await db.storage.from("originals").remove([`${draftId}/x.jpg`]);
    await db.from("events").delete().eq("id", draftId);
  });

  test("anon cannot read draft events or their photos", async () => {
    const db = anon();
    expect((await db.from("events").select("id").eq("id", draftId)).data).toEqual([]);
    expect((await db.from("photos").select("id").eq("id", draftPhoto)).data).toEqual([]);
  });
  test("anon cannot read secrets, audit logs, messages, removal requests, analytics", async () => {
    const db = anon();
    for (const t of ["event_secrets", "audit_logs", "contact_messages", "removal_requests", "analytics_events", "profiles", "upload_batches"] as const) {
      const { data } = await db.from(t).select("*").limit(1);
      expect(data ?? [], t).toEqual([]);
    }
  });
  test("anon cannot write content", async () => {
    const db = anon();
    const { error } = await db.from("events").insert({ title: "hack", slug: "hack" });
    expect(error).not.toBeNull();
    const up = await db.storage.from("originals").upload(`${draftId}/evil.jpg`, Buffer.from("x"));
    expect(up.error).not.toBeNull();
    const del = await db.from("photos").delete().eq("id", draftPhoto).select();
    expect(del.data ?? []).toEqual([]);
  });
  test("private buckets cannot be read or listed anonymously", async () => {
    const db = anon();
    const { data, error } = await db.storage.from("originals").download(`${draftId}/x.jpg`);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    const list = await db.storage.from("media").list(draftId);
    expect(list.data ?? []).toEqual([]);
    const pub = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/originals/${draftId}/x.jpg`);
    expect(pub.status).toBeGreaterThanOrEqual(400);
  });
  test("RPCs reserved for staff refuse anon", async () => {
    const { data, error } = await anon().rpc("analytics_summary", { p_days: 30 });
    expect(error !== null || (data ?? []).length === 0).toBe(true);
  });
});

test.describe("API hardening", () => {
  test("upload + admin endpoints require a staff session", async ({ request }) => {
    for (const path of ["/api/uploads/batch", "/api/uploads/prepare", "/api/uploads/complete", "/api/uploads/cancel", "/api/admin/revalidate"]) {
      const res = await request.post(path, { data: {} });
      expect([401, 403], path).toContain(res.status());
    }
  });
  test("cron requires the secret", async ({ request }) => {
    expect((await request.get("/api/cron/cleanup")).status()).toBe(401);
    expect((await request.get("/api/cron/cleanup", { headers: { Authorization: "Bearer wrong" } })).status()).toBe(401);
  });
  test("cross-origin POST is rejected", async ({ request }) => {
    const res = await request.post("/api/unlock", { headers: { Origin: "https://evil.example" }, data: { eventId: "6a1b8c43-6b41-4a8f-9d3e-1f2a3b4c5d6e", password: "x" } });
    expect(res.status()).toBe(403);
  });
  test("unlock is rate limited", async ({ request }) => {
    const { data: ev } = await admin().from("events").select("id").eq("status", "published").limit(1).single();
    let last = 0;
    for (let i = 0; i < 15; i++) last = (await request.post("/api/unlock", { headers: { "x-forwarded-for": "203.0.113.77" }, data: { eventId: ev!.id, password: `bad-${i}` } })).status();
    expect(last).toBe(429);
  });
  test("security headers are set", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["referrer-policy"]).toBeTruthy();
  });
  test("secret key never reaches the browser bundle", async ({ page }) => {
    const scripts: string[] = [];
    page.on("response", async (r) => { if (r.url().endsWith(".js")) scripts.push(await r.text()); });
    await page.goto("/");
    await page.goto("/events");
    const secret = process.env.SUPABASE_SECRET_KEY!;
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) expect(s.includes(secret)).toBe(false);
  });
  test("admin pages redirect anonymous visitors to login", async ({ page }) => {
    await page.goto("/admin/settings");
    await expect(page).toHaveURL(/\/login/);
  });
});
