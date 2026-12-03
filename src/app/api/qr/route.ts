import QRCode from "qrcode";
import { publicEnv } from "@/lib/env";
import { handle, json } from "@/lib/http";

export const runtime = "nodejs";

/** QR code (SVG) for a path on this site only — never for arbitrary external URLs. */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const path = url.searchParams.get("path") ?? "/";
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 300) return json({ error: "Invalid path" }, 400);
  const target = `${publicEnv.siteUrl}${path}`;
  const dark = url.searchParams.get("theme") === "light" ? "#101010" : "#F5F5F5";
  const light = url.searchParams.get("theme") === "light" ? "#FFFFFF" : "#101010";
  const svg = await QRCode.toString(target, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark, light } });
  const download = url.searchParams.get("download") === "1";
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
      ...(download ? { "Content-Disposition": `attachment; filename="qr${path.replace(/[^a-z0-9]+/gi, "-")}.svg"` } : {}),
    },
  });
});
