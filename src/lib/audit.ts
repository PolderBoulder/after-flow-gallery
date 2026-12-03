import "server-only";
import { getAdminClient } from "@/lib/supabase/clients";
import type { CurrentUser } from "@/lib/auth";
import type { Json } from "@/lib/supabase/database.types";

export async function audit(
  actor: CurrentUser | null,
  action: string,
  entityType = "",
  entityId = "",
  details: Record<string, unknown> = {},
) {
  try {
    await getAdminClient().from("audit_logs").insert({
      actor_id: actor?.id ?? null,
      actor_email: actor?.email ?? "",
      action,
      entity_type: entityType,
      entity_id: entityId,
      details: details as { [key: string]: Json },
    });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
