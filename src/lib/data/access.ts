import "server-only";
import { cookies } from "next/headers";
import { getAdminClient } from "@/lib/supabase/clients";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { serverEnv } from "@/lib/env.server";
import { accessCookieName, verifyAccessToken } from "@/lib/security/access-token";

export type AccessKind = "open" | "unlocked" | "granted" | "staff" | "locked" | "login" | "denied" | "notfound";

export type EventAccessInput = {
  id: string;
  status: string;
  visibility: string;
  is_password_protected: boolean;
  deleted_at: string | null;
};

/**
 * Single source of truth for "may this visitor see this event's photos?".
 * open      – public/unlisted, no password (anon RLS also allows it)
 * unlocked  – password event with a valid signed access cookie
 * granted   – private event, signed-in user with a gallery_access grant
 * staff     – owner/admin (sees drafts in preview)
 * locked    – password required
 * login     – private event, visitor not signed in
 * denied    – signed in but no grant
 * notfound  – draft/archived/deleted for non-staff
 */
export async function resolveEventAccess(event: EventAccessInput | null): Promise<AccessKind> {
  if (!event || event.deleted_at) return "notfound";
  const needsUser = event.status !== "published" || event.visibility === "private";
  const user = needsUser || event.is_password_protected ? await getCurrentUser() : null;
  if (user && isStaff(user)) return "staff";
  if (event.status !== "published") return "notfound";

  if (event.visibility === "private") {
    if (!user) return "login";
    const { data } = await getAdminClient()
      .from("gallery_access").select("user_id").eq("event_id", event.id).eq("user_id", user.id).maybeSingle();
    return data ? "granted" : "denied";
  }
  if (event.is_password_protected) {
    const { data: secret } = await getAdminClient()
      .from("event_secrets").select("password_version").eq("event_id", event.id).maybeSingle();
    const token = (await cookies()).get(accessCookieName(event.id))?.value;
    return verifyAccessToken(serverEnv.accessTokenSecret, token, event.id, secret?.password_version ?? 1) ? "unlocked" : "locked";
  }
  return "open";
}

export const canSeePhotos = (a: AccessKind) => a === "open" || a === "unlocked" || a === "granted" || a === "staff";
