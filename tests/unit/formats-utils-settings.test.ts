import { describe, expect, it } from "vitest";
import { extensionFor, resolveMime, sniffMime } from "@/lib/images/formats";
import { clampInt, cleanText, formatBytes, isUuid, slugify } from "@/lib/utils";
import { DEFAULT_SETTINGS, parseSettings } from "@/lib/settings-schema";
import { deviceFromUA } from "@/lib/analytics";

describe("formats", () => {
  it("resolves MIME from type or extension (HEIC often has no type)", () => {
    expect(resolveMime("IMG_1.HEIC", "")).toBe("image/heic");
    expect(resolveMime("a.jpg", "image/jpg")).toBe("image/jpeg");
    expect(resolveMime("a.png", "image/png")).toBe("image/png");
    expect(resolveMime("doc.pdf", "application/pdf")).toBeNull();
    expect(resolveMime("evil.svg", "image/svg+xml")).toBeNull();
    expect(extensionFor("image/jpeg")).toBe("jpg");
  });
  it("sniffs magic bytes and ignores declared names", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const heic = new Uint8Array([0, 0, 0, 0x18, ...Buffer.from("ftypheic")]);
    const html = new Uint8Array(Buffer.from("<html><body>hi</body></html>"));
    expect(sniffMime(jpeg)).toBe("image/jpeg");
    expect(sniffMime(png)).toBe("image/png");
    expect(sniffMime(heic)).toBe("image/heic");
    expect(sniffMime(html)).toBeNull();
  });
});

describe("utils", () => {
  it("slugifies accents, symbols and empties", () => {
    expect(slugify("Café Noir & Friends — 2026!")).toBe("cafe-noir-and-friends-2026");
    expect(slugify("   ")).toBe("untitled");
    expect(slugify("a".repeat(200)).length).toBeLessThanOrEqual(80);
  });
  it("clamps ints and validates uuids", () => {
    expect(clampInt("999", 1, 100, 10)).toBe(100);
    expect(clampInt("abc", 1, 100, 10)).toBe(10);
    expect(isUuid("6a1b8c43-6b41-4a8f-9d3e-1f2a3b4c5d6e")).toBe(true);
    expect(isUuid("../../etc/passwd")).toBe(false);
  });
  it("cleans text (control chars, length)", () => {
    expect(cleanText("  hi\u0000there  ", 100)).toBe("hithere");
    expect(cleanText("x".repeat(50), 10)).toHaveLength(10);
    expect(formatBytes(1536)).toMatch(/1\.5 KB/);
  });
});

describe("settings", () => {
  it("has brand defaults from the brief", () => {
    expect(DEFAULT_SETTINGS.colors.accent.toUpperCase()).toBe("#D4FF00");
    expect(DEFAULT_SETTINGS.brand.tagline).toBe("The moment ends. The memories flow.");
    expect(DEFAULT_SETTINGS.downloads.allowOriginal).toBe(false);
  });
  it("falls back per section when stored data is invalid", () => {
    const s = parseSettings({ colors: { accent: "not-a-colour" }, brand: { name: "My Brand" } });
    expect(s.brand.name).toBe("My Brand");
    expect(s.colors.accent.toUpperCase()).toBe("#D4FF00");
  });
});

describe("analytics", () => {
  it("classifies devices without storing the UA", () => {
    expect(deviceFromUA("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile")).toBe("mobile");
    expect(deviceFromUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)")).toBe("desktop");
  });
});
