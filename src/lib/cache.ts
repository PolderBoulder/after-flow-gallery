import "server-only";
import { revalidateTag } from "next/cache";

export const TAGS = {
  gallery: "gallery",
  settings: "settings",
  event: (id: string) => `event:${id}`,
} as const;

/** Expire public caches immediately so changes show up on the next request (no redeploy). */
export function invalidate(...tags: string[]) {
  for (const tag of new Set(tags.length ? tags : [TAGS.gallery])) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Outside a request context (scripts/tests) there is nothing to invalidate.
    }
  }
}
