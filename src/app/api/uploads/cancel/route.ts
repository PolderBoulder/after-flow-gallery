import { z } from "zod";
import { assertRole, canContribute } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/clients";
import { hardDeletePhotos } from "@/lib/images/pipeline";
import { assertSameOrigin, handle, json } from "@/lib/http";

export const runtime = "nodejs";

const Body = z.object({ photoIds: z.array(z.uuid()).min(1).max(1000) });

/** Remove reserved-but-unfinished uploads (status uploading/failed) so no orphan entries remain. */
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const user = await assertRole("photographer");
  const { photoIds } = Body.parse(await req.json());
  const db = getAdminClient();
  const { data } = await db.from("photos").select("id, event_id, status, upload_batch_id").in("id", photoIds).in("status", ["uploading", "failed"]);
  const allowed: string[] = [];
  for (const p of data ?? []) if (await canContribute(user, p.event_id)) allowed.push(p.id);
  const removed = await hardDeletePhotos(allowed);
  for (const b of new Set((data ?? []).map((p) => p.upload_batch_id).filter(Boolean) as string[])) {
    await db.rpc("refresh_batch_counts", { p_batch: b });
  }
  return json({ removed });
});
