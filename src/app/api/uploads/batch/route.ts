import { z } from "zod";
import { assertRole, canContribute, HttpError } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/clients";
import { assertSameOrigin, handle, json } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

const Body = z.object({ eventId: z.uuid(), albumId: z.uuid().nullable().optional(), total: z.number().int().min(1).max(20000) });

/** Opens an upload batch (shown in Upload history). */
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const user = await assertRole("photographer");
  const body = Body.parse(await req.json());
  if (!(await canContribute(user, body.eventId))) throw new HttpError(403, "You cannot upload to this event");
  const { data, error } = await getAdminClient().from("upload_batches")
    .insert({ event_id: body.eventId, album_id: body.albumId ?? null, created_by: user.id, total_files: body.total })
    .select("id").single();
  if (error) throw new HttpError(500, error.message);
  await audit(user, "upload.batch_started", "event", body.eventId, { batchId: data.id, total: body.total });
  return json({ batchId: data.id });
});
