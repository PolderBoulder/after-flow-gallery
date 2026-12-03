"use server";
import { headers } from "next/headers";
import { assertRole, HttpError } from "@/lib/auth";
import { createUserClient, getAdminClient } from "@/lib/supabase/clients";
import { audit } from "@/lib/audit";
import { attempt, str, uuid } from "@/lib/form";
import { publicEnv } from "@/lib/env";
import type { ActionResult } from "@/components/ui/action-form";

const ROLES = ["owner", "admin", "photographer", "viewer"] as const;
type Role = (typeof ROLES)[number];

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : publicEnv.siteUrl;
}

/** Invite by email (Supabase sends the invite; requires SMTP in production). */
export async function inviteUser(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const owner = await assertRole("owner");
    const email = str(fd, "email", 254).toLowerCase();
    const role = str(fd, "role") as Role;
    const displayName = str(fd, "display_name", 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address");
    if (!ROLES.includes(role) || role === "owner") throw new HttpError(400, "Choose a role");
    const admin = getAdminClient();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { display_name: displayName },
      redirectTo: `${await siteOrigin()}/auth/confirm?next=/account`,
    });
    if (error) throw new HttpError(400, error.message);
    // Role is stored in app_metadata (not user-editable) and on the profile.
    await admin.auth.admin.updateUserById(data.user.id, { app_metadata: { role } });
    await admin.from("profiles").upsert({ id: data.user.id, email, display_name: displayName || email.split("@")[0], role }, { onConflict: "id" });
    await audit(owner, "user.invited", "user", data.user.id, { email, role });
    return { ok: true, message: `Invitation sent to ${email}` };
  });
}

export async function updateUserRole(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const owner = await assertRole("owner");
    const id = uuid(fd, "id");
    const role = str(fd, "role") as Role;
    if (!id || !ROLES.includes(role)) throw new HttpError(400, "Invalid input");
    if (id === owner.id && role !== "owner") throw new HttpError(400, "You cannot remove your own owner role");
    const db = await createUserClient();
    const { error } = await db.from("profiles").update({ role }).eq("id", id);
    if (error) throw error;
    await getAdminClient().auth.admin.updateUserById(id, { app_metadata: { role } });
    await audit(owner, "user.role_changed", "user", id, { role });
  }, "Role updated");
}

export async function setUserActive(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const owner = await assertRole("owner");
    const id = uuid(fd, "id");
    const active = fd.get("active") === "1";
    if (!id) throw new HttpError(400, "Invalid input");
    if (id === owner.id) throw new HttpError(400, "You cannot deactivate yourself");
    const db = await createUserClient();
    await db.from("profiles").update({ deactivated_at: active ? null : new Date().toISOString() }).eq("id", id);
    // Ban at the auth level too so existing sessions cannot refresh.
    await getAdminClient().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
    await audit(owner, active ? "user.reactivated" : "user.deactivated", "user", id);
  }, "User updated");
}

export async function deleteUser(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const owner = await assertRole("owner");
    const id = uuid(fd, "id");
    if (!id || id === owner.id) throw new HttpError(400, "Invalid user");
    const { error } = await getAdminClient().auth.admin.deleteUser(id);
    if (error) throw error;
    await audit(owner, "user.deleted", "user", id);
  }, "User deleted");
}

/** Signed-in user changes their own name/password. */
export async function updateAccount(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("viewer");
    const db = await createUserClient();
    const displayName = str(fd, "display_name", 120);
    if (displayName) await db.from("profiles").update({ display_name: displayName }).eq("id", user.id);
    const password = String(fd.get("password") ?? "");
    if (password) {
      if (password.length < 10) throw new HttpError(400, "Use at least 10 characters for your password");
      if (password !== String(fd.get("password_confirm") ?? "")) throw new HttpError(400, "Passwords do not match");
      const { error } = await db.auth.updateUser({ password });
      if (error) throw new HttpError(400, error.message);
      await audit(user, "user.password_changed", "user", user.id);
    }
  }, "Account updated");
}
