import { timingSafeEqual } from "node:crypto";
import { runCleanup } from "@/lib/cleanup";
import { serverEnv } from "@/lib/env.server";
import { handle, json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Daily housekeeping (Vercel Cron → GET with `Authorization: Bearer $CRON_SECRET`):
 *  - abandoned uploads (status 'uploading' > 24h) → removed with their storage objects
 *  - stuck processing (> 15 min) → marked failed so they can be retried
 *  - trash older than the retention period → permanently deleted
 *  - analytics older than the retention period → deleted
 */
export const GET = handle(async (req: Request) => {
  const secret = serverEnv.cronSecret;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return json({ error: "Unauthorized" }, 401);
  }
  return json(await runCleanup());
});
