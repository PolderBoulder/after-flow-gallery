import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Gallery access token for password-protected events.
 * payload = eventId.version.expiresAt ; token = payload.signatureB64url
 * Changing the event password bumps `version`, which invalidates all issued tokens.
 */
export function signAccessToken(secret: string, eventId: string, version: number, ttlSeconds: number, now = Date.now()) {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  const payload = `${eventId}.${version}.${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAccessToken(secret: string, token: string | undefined, eventId: string, version: number, now = Date.now()) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [id, ver, exp, sig] = parts;
  if (id !== eventId || Number(ver) !== version) return false;
  if (!/^\d+$/.test(exp) || Number(exp) < Math.floor(now / 1000)) return false;
  const expected = createHmac("sha256", secret).update(`${id}.${ver}.${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const accessCookieName = (eventId: string) => `af_access_${eventId.replace(/-/g, "")}`;
