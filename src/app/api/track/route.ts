import { z } from "zod";
import { track } from "@/lib/analytics";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { getAdminClient } from "@/lib/supabase/clients";
import { handle, json } from "@/lib/http";

export const runtime = "nodejs";

const Body = z.object({
  kind: z.enum(["page_view", "event_view", "photo_view", "share"]),
  eventId: z.uuid().nullable().optional(),
  albumId: z.uuid().nullable().optional(),
  photoId: z.uuid().nullable().optional(),
  path: z.string().max(300).optional(),
  referrer: z.string().max(500).optional(),
});

export const POST = handle(async (req: Request) => {
  const rl = rateLimit(`track:${clientKey(req.headers)}`, 240, 60_000);
  if (!rl.ok) return json({ ok: false }, 429);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false }, 400);
  const b = parsed.data;
  // Only count views of events/photos that actually exist (prevents junk rows / FK errors).
  if (b.photoId) {
    const { data } = await getAdminClient().from("photos").select("event_id").eq("id", b.photoId).maybeSingle();
    if (!data) return json({ ok: false }, 400);
    b.eventId = data.event_id;
  }
  await track(b.kind, { ...b, ua: req.headers.get("user-agent") });
  return json({ ok: true });
});
