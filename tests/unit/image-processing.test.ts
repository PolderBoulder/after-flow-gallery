import { describe, expect, it } from "vitest";
import sharp from "sharp";
import exifr from "exifr";
import { processImage, variantPath } from "@/lib/images/process";
import { makeSampleJpeg } from "../../scripts/lib/images";

const OPTS = { quality: 80, avif: false, largeSize: 2400 };

describe("processImage", () => {
  it("creates all variants, keeps camera EXIF in the DB fields, strips GPS from every output", async () => {
    const original = await makeSampleJpeg(7);
    expect((await exifr.gps(original))?.latitude).toBeCloseTo(52.37, 1); // fixture really has GPS
    const out = await processImage(original, OPTS);
    expect(out.variants.map((v) => v.kind).sort()).toEqual(["lg", "md", "og", "sm", "thumb"]);
    expect(out.exif.camera).toContain("Synthetic Test Camera");
    expect(JSON.stringify(out.exif)).not.toMatch(/GPS|latitude/i);
    for (const v of out.variants) {
      const meta = await exifr.parse(v.data, { gps: true }).catch(() => undefined);
      expect(meta?.latitude).toBeUndefined();
      expect(meta?.Make).toBeUndefined();
    }
    expect(out.blurDataUrl).toMatch(/^data:image\/webp;base64,/);
    expect(out.dominantColor).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("applies EXIF orientation (portrait from rotated landscape pixels)", async () => {
    const raw = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#336699" } })
      .jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const out = await processImage(raw, OPTS);
    expect(out.width).toBe(800);
    expect(out.height).toBe(1200);
    const thumb = out.variants.find((v) => v.kind === "thumb")!;
    expect(thumb.height).toBeGreaterThan(thumb.width);
  });

  it("never upscales and respects the long-edge boxes", async () => {
    const small = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#000" } }).png().toBuffer();
    const out = await processImage(small, OPTS);
    for (const v of out.variants) expect(Math.max(v.width, v.height)).toBeLessThanOrEqual(640);
  });

  it("rejects files that are not images", async () => {
    await expect(processImage(Buffer.from("<script>alert(1)</script>".repeat(10)), OPTS)).rejects.toThrow(/Unsupported/);
  });

  it("processes a full-size 24 MP camera JPEG within the serverless time budget", async () => {
    const big = await makeSampleJpeg(24, { width: 6000, height: 4000, quality: 92 });
    const t0 = performance.now();
    const out = await processImage(big, OPTS);
    const ms = performance.now() - t0;
    console.log(`24 MP (${(big.length / 1048576).toFixed(1)} MB) processed in ${Math.round(ms)} ms`);
    expect(out.width).toBe(6000);
    expect(ms).toBeLessThan(30_000);
  });

  it("builds deterministic storage paths", () => {
    expect(variantPath("e", "p", "og", "jpeg")).toBe("e/p/og.jpg");
  });
});
