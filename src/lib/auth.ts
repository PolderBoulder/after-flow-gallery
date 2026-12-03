import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createUserClient } from "@/lib/supabase/clients";

export type Role = "owner" | "admin" | "photographer" | "viewer";
const RANK: Record<Role, number> = { owner: 100, admin: 80, photographer: 40, viewer: 10 };

export type CurrentUser = { id: string; email: string; displayName: string; role: Role };

/** Verified user (getUser validates the JWT with Supabase Auth, unlike getSession). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, display_name, role, deactivated_at")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile || profile.deactivated_at) return null;
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.display_name || profile.email,
    role: profile.role as Role,
  };
});

export function hasRole(user: CurrentUser | null, min: Role) {
  return !!user && RANK[user.role] >= RANK[min];
}

export function isStaff(user: CurrentUser | null) {
  return hasRole(user, "admin");
}

/** For pages: redirect to login / forbidden. */
export async function requireRole(min: Role = "admin"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasRole(user, min)) redirect("/forbidden");
  return user;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** For server actions / route handlers: throw instead of redirecting. */
export async function assertRole(min: Role = "admin"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Not signed in");
  if (!hasRole(user, min)) throw new HttpError(403, "Not allowed");
  return user;
}

/** Can this user upload to / manage photos of the event? (staff or assigned photographer) */
export async function canContribute(user: CurrentUser, eventId: string) {
  if (isStaff(user)) return true;
  if (user.role !== "photographer") return false;
  const supabase = await createUserClient();
  const { data } = await supabase.rpc("can_contribute", { p_event: eventId });
  return data === true;
}
