import { cookies } from "next/headers";
import { z } from "zod";
import { getAdminClient } from "@/lib/supabase/clients";
import { verifyPassword } from "@/lib/security/password";
import { accessCookieName, signAccessToken } from "@/lib/security/access-token";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { serverEnv } from "@/lib/env.server";
import { assertSameOrigin, handle, json } from "@/lib/http";

export const runtime = "nodejs";
const TTL = 60 * 60 * 24 * 30; // 30 days

const Body = z.object({ eventId: z.uuid(), password: z.string().min(1).max(200) });

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const { eventId, password } = Body.parse(await req.json());
  const rl = rateLimit(`unlock:${clientKey(req.headers)}:${eventId}`, 8, 10 * 60 * 1000);
  if (!rl.ok) return json({ error: "rate" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });

  const db = getAdminClient();
  const { data: event } = await db.from("events").select("id, status, is_password_protected, deleted_at").eq("id", eventId).maybeSingle();
  if (!event || event.deleted_at || event.status !== "published" || !event.is_password_protected) return json({ error: "invalid" }, 400);
  const { data: secret } = await db.from("event_secrets").select("password_hash, password_version").eq("event_id", eventId).maybeSingle();
  if (!(await verifyPassword(password, secret?.password_hash))) return json({ error: "invalid" }, 401);

  const token = signAccessToken(serverEnv.accessTokenSecret, eventId, secret!.password_version, TTL);
  (await cookies()).set(accessCookieName(eventId), token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TTL,
  });
  return json({ ok: true });
});
