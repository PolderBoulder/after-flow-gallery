// Shared (client + server) upload/format rules.
export const ACCEPTED_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"] as const;
export type AcceptedMime = (typeof ACCEPTED_MIME)[number];

const EXT_TO_MIME: Record<string, AcceptedMime> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", jfif: "image/jpeg",
  png: "image/png", webp: "image/webp", avif: "image/avif",
  heic: "image/heic", heif: "image/heif",
};

export const ACCEPT_ATTR = ".jpg,.jpeg,.png,.webp,.avif,.heic,.heif,image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif";

/** Browsers often report HEIC as "" or application/octet-stream — fall back to the extension. */
export function resolveMime(name: string, type: string): AcceptedMime | null {
  const t = (type || "").toLowerCase();
  if ((ACCEPTED_MIME as readonly string[]).includes(t)) return t as AcceptedMime;
  if (t === "image/jpg" || t === "image/pjpeg") return "image/jpeg";
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return EXT_TO_MIME[ext] ?? null;
}

export function extensionFor(mime: AcceptedMime) {
  return { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/heic": "heic", "image/heif": "heif" }[mime];
}

/** Magic-byte sniffing on the server: never trust the client-declared type. */
export function sniffMime(buf: Uint8Array): AcceptedMime | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  const ascii = (s: number, e: number) => String.fromCharCode(...buf.slice(s, e));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (brand === "avif" || brand === "avis") return "image/avif";
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand)) return "image/heic";
  }
  return null;
}
