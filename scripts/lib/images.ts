import sharp from "sharp";

/**
 * Generate a clearly-labelled abstract test image (no real photography).
 * Embeds camera EXIF *and GPS coordinates* so tests can prove GPS is stripped on publish.
 */
export async function makeSampleJpeg(seed: number, opts: { width?: number; height?: number; label?: string; quality?: number } = {}) {
  const portrait = seed % 4 === 1;
  const width = opts.width ?? (portrait ? 1200 : 1800);
  const height = opts.height ?? (portrait ? 1800 : 1200);
  const hue = (seed * 47) % 360;
  const h2 = (hue + 40 + (seed % 5) * 20) % 360;
  const cx = 20 + ((seed * 13) % 60);
  const cy = 20 + ((seed * 29) % 60);
  const label = opts.label ?? "SAMPLE";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <radialGradient id="g" cx="${cx}%" cy="${cy}%" r="85%">
      <stop offset="0" stop-color="hsl(${hue},85%,58%)"/>
      <stop offset="0.55" stop-color="hsl(${h2},60%,22%)"/>
      <stop offset="1" stop-color="#101010"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <circle cx="${(cx * width) / 100}" cy="${(cy * height) / 100}" r="${Math.min(width, height) * 0.18}" fill="#D4FF00" fill-opacity="0.18"/>
  <text x="50%" y="52%" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${Math.round(width / 9)}" fill="#F5F5F5" fill-opacity="0.85">${label}</text>
  <text x="50%" y="62%" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${Math.round(width / 40)}" fill="#F5F5F5" fill-opacity="0.6">After-FLOW test image #${seed}</text>
</svg>`;
  return sharp(Buffer.from(svg))
    .jpeg({ quality: opts.quality ?? 80 })
    .withExif({
      IFD0: { Make: "AFTERFLOW", Model: "Synthetic Test Camera", Copyright: "Sample content — safe to delete" },
      IFD2: { FNumber: "28/10", ExposureTime: "1/250", ISOSpeedRatings: "800", FocalLength: "35/1" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "52/1 22/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "4/1 53/1 0/1" },
    })
    .toBuffer();
}
