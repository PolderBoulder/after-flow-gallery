import { assertRole } from "@/lib/auth";
import { invalidate, TAGS } from "@/lib/cache";
import { assertSameOrigin, handle, json } from "@/lib/http";

/** Staff-only cache flush, used by CLI scripts (seed/remove sample) that write to the database directly. */
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  await assertRole("admin");
  invalidate(TAGS.gallery, TAGS.settings);
  return json({ ok: true });
});
