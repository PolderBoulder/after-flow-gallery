import { beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { accessCookieName, signAccessToken, verifyAccessToken } from "@/lib/security/access-token";
import { _resetRateLimits, clientKey, rateLimit } from "@/lib/security/rate-limit";

const SECRET = "x".repeat(40);
const EVENT = "6a1b8c43-6b41-4a8f-9d3e-1f2a3b4c5d6e";

describe("gallery passwords", () => {
  it("hashes with scrypt + random salt and verifies", async () => {
    const a = await hashPassword("party-2026");
    const b = await hashPassword("party-2026");
    expect(a).toMatch(/^scrypt\$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain("party-2026");
    expect(await verifyPassword("party-2026", a)).toBe(true);
    expect(await verifyPassword("party-2025", a)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
    expect(await verifyPassword("anything", "garbage")).toBe(false);
  });
});

describe("access tokens", () => {
  it("accepts a valid token for the same event + version", () => {
    const t = signAccessToken(SECRET, EVENT, 1, 3600);
    expect(verifyAccessToken(SECRET, t, EVENT, 1)).toBe(true);
  });
  it("rejects other events, bumped versions, expiry, tampering and wrong secret", () => {
    const now = Date.now();
    const t = signAccessToken(SECRET, EVENT, 1, 60, now);
    expect(verifyAccessToken(SECRET, t, "00000000-0000-4000-8000-000000000000", 1, now)).toBe(false);
    expect(verifyAccessToken(SECRET, t, EVENT, 2, now)).toBe(false);
    expect(verifyAccessToken(SECRET, t, EVENT, 1, now + 61_000)).toBe(false);
    expect(verifyAccessToken(SECRET, t.replace(/.$/, (c) => (c === "A" ? "B" : "A")), EVENT, 1, now)).toBe(false);
    expect(verifyAccessToken("y".repeat(40), t, EVENT, 1, now)).toBe(false);
    expect(verifyAccessToken(SECRET, undefined, EVENT, 1, now)).toBe(false);
  });
  it("derives a cookie-safe name", () => {
    expect(accessCookieName(EVENT)).toMatch(/^af_access_[0-9a-f]{32}$/);
  });
});

describe("rate limiting", () => {
  beforeEach(() => _resetRateLimits());
  it("blocks after the limit within the window and resets afterwards", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) expect(rateLimit("k", 5, 1000, t).ok).toBe(true);
    const blocked = rateLimit("k", 5, 1000, t + 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
    expect(rateLimit("k", 5, 1000, t + 1001).ok).toBe(true);
  });
  it("keys on the first forwarded IP", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
  });
});
