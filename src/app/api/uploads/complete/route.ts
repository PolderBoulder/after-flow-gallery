import { z } from "zod";
import { assertRole, canContribute, HttpError } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/clients";
import { processPhoto } from "@/lib/images/pipeline";
import { assertSameOrigin, handle, json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60; // Vercel Hobby limit; one photo takes ~1 s

const Body = z.object({ photoId: z.uuid() });

/** Called by the browser after the original has been uploaded (also used for "retry processing"). */
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const user = await assertRole("photographer");
  const { photoId } = Body.parse(await req.json());
  const { data: photo } = await getAdminClient().from("photos").select("id, event_id, status").eq("id", photoId).maybeSingle();
  if (!photo) throw new HttpError(404, "Photo not found");
  if (!(await canContribute(user, photo.event_id))) throw new HttpError(403, "Not allowed");
  if (photo.status === "processing") throw new HttpError(409, "Already processing");
  const result = await processPhoto(photoId);
  return json(result, result.ok ? 200 : 422);
});
