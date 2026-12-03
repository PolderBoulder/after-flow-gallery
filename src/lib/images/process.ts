import "server-only";
import sharp from "sharp";
import exifr from "exifr";
import { sniffMime } from "./formats";

sharp.cache(false); // keep serverless memory flat
sharp.concurrency(1);

export type VariantKind = "thumb" | "sm" | "md" | "lg" | "og";
export type VariantFormat = "webp" | "avif" | "jpeg";

export type ProcessOptions = { quality: number; avif: boolean; largeSize: number };

/** Long-edge boxes. `lg` is configurable in Settings → Images. */
export function variantPlan(opts: ProcessOptions) {
  const plan: Array<{ kind: VariantKind; box: number; format: VariantFormat }> = [
    { kind: "thumb", box: 480, format: "webp" },
    { kind: "sm", box: 960, format: "webp" },
    { kind: "md", box: 1600, format: "webp" },
    { kind: "lg", box: opts.largeSize, format: "webp" },
    { kind: "og", box: 1200, format: "jpeg" },
  ];
  if (opts.avif) {
    for (const k of ["sm", "md", "lg"] as const) {
      plan.push({ kind: k, box: k === "lg" ? opts.largeSize : k === "md" ? 1600 : 960, format: "avif" });
    }
  }
  return plan;
}

export type ProcessedVariant = {
  kind: VariantKind;
  format: VariantFormat;
  width: number;
  height: number;
  data: Buffer;
};

export type ProcessedImage = {
  width: number;
  height: number;
  blurDataUrl: string;
  dominantColor: string;
  takenAt: string | null;
  exif: Record<string, string | number>;
  variants: ProcessedVariant[];
};

type ExifPick = {
  Make?: string; Model?: string; LensModel?: string; FNumber?: number; ExposureTime?: number;
  ISO?: number; FocalLength?: number; DateTimeOriginal?: Date | string; CreateDate?: Date | string;
};

async function readExif(buf: Buffer) {
  try {
    const e = (await exifr.parse(buf, {
      pick: ["Make", "Model", "LensModel", "FNumber", "ExposureTime", "ISO", "FocalLength", "DateTimeOriginal", "CreateDate"],
      gps: false,
    })) as ExifPick | undefined;
    if (!e) return { exif: {}, takenAt: null };
    const exif: Record<string, string | number> = {};
    const camera = [e.Make, e.Model].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    if (camera) exif.camera = camera.slice(0, 80);
    if (e.LensModel) exif.lens = String(e.LensModel).slice(0, 80);
    if (e.FocalLength) exif.focalLength = `${Math.round(e.FocalLength)}mm`;
    if (e.FNumber) exif.aperture = `ƒ/${Number(e.FNumber).toFixed(1).replace(/\.0$/, "")}`;
    if (e.ExposureTime) exif.shutter = e.ExposureTime >= 1 ? `${e.ExposureTime}s` : `1/${Math.round(1 / e.ExposureTime)}s`;
    if (e.ISO) exif.iso = Number(e.ISO);
    const dt = e.DateTimeOriginal ?? e.CreateDate;
    const d = dt instanceof Date ? dt : dt ? new Date(dt) : null;
    const takenAt = d && !Number.isNaN(d.getTime()) && d.getFullYear() > 1990 ? d.toISOString() : null;
    return { exif, takenAt };
  } catch {
    return { exif: {}, takenAt: null };
  }
}

async function heicToJpeg(buf: Buffer): Promise<Buffer> {
  // sharp's prebuilt libvips has no HEVC decoder (patent licensing), so HEIC goes through libheif-js.
  const { default: convert } = (await import("heic-convert")) as unknown as {
    default: (o: { buffer: Buffer; format: "JPEG"; quality: number }) => Promise<ArrayBuffer>;
  };
  const out = await convert({ buffer: buf, format: "JPEG", quality: 0.95 });
  return Buffer.from(out);
}

/**
 * Full pipeline for one original: validate → (HEIC→JPEG) → auto-orient → EXIF (no GPS) →
 * variants (metadata stripped; sharp drops EXIF/XMP/GPS unless withMetadata() is used) →
 * blur placeholder + dominant colour.
 */
export async function processImage(original: Buffer, opts: ProcessOptions): Promise<ProcessedImage> {
  const sniffed = sniffMime(original);
  if (!sniffed) throw new Error("Unsupported or corrupted image file (unrecognised signature)");

  const { exif, takenAt } = await readExif(original);
  const input = sniffed === "image/heic" || sniffed === "image/heif" ? await heicToJpeg(original) : original;

  const meta = await sharp(input, { failOn: "error", limitInputPixels: 268_402_689 }).metadata();
  if (!meta.width || !meta.height) throw new Error("Could not read image dimensions");
  const swap = (meta.orientation ?? 1) >= 5;
  const width = swap ? meta.height : meta.width;
  const height = swap ? meta.width : meta.height;

  // Decode + orient once into an sRGB master no larger than the biggest variant.
  const maxBox = Math.max(opts.largeSize, 1600);
  const master = await sharp(input, { failOn: "error", limitInputPixels: 268_402_689 })
    .rotate()
    .resize({ width: maxBox, height: maxBox, fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb")
    .png({ compressionLevel: 0 })
    .toBuffer();

  const variants: ProcessedVariant[] = [];
  for (const v of variantPlan(opts)) {
    let p = sharp(master).resize({ width: v.box, height: v.box, fit: "inside", withoutEnlargement: true });
    if (v.format === "webp") p = p.webp({ quality: opts.quality, effort: 4, smartSubsample: true });
    else if (v.format === "avif") p = p.avif({ quality: Math.max(40, opts.quality - 22), effort: 3 });
    else p = p.flatten({ background: "#101010" }).jpeg({ quality: opts.quality, mozjpeg: true, progressive: true });
    const { data, info } = await p.toBuffer({ resolveWithObject: true });
    variants.push({ kind: v.kind, format: v.format, width: info.width, height: info.height, data });
  }

  const tiny = await sharp(master).resize({ width: 24, height: 24, fit: "inside" }).webp({ quality: 40 }).toBuffer();
  const { dominant } = await sharp(master).resize(64, 64, { fit: "inside" }).stats();
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

  return {
    width,
    height,
    blurDataUrl: `data:image/webp;base64,${tiny.toString("base64")}`,
    dominantColor: `#${toHex(dominant.r)}${toHex(dominant.g)}${toHex(dominant.b)}`,
    takenAt,
    exif,
    variants,
  };
}

export function variantPath(eventId: string, photoId: string, kind: VariantKind, format: VariantFormat) {
  return `${eventId}/${photoId}/${kind}.${format === "jpeg" ? "jpg" : format}`;
}
