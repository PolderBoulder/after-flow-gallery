/**
 * Create (or promote) the first owner account.
 *   npm run create-owner -- --email you@example.com [--password '...'] [--name 'Your Name']
 * Without --password a strong random password is generated and printed ONCE to this terminal.
 * Public sign-up is disabled; every further account is created via Admin → Users (invite).
 */
import { randomBytes } from "node:crypto";
import { arg } from "./lib/env";
import { adminClient } from "./lib/supabase";

const email = arg("email") ?? process.env.OWNER_EMAIL;
if (!email) { console.error("Usage: npm run create-owner -- --email you@example.com [--password ...]"); process.exit(1); }
const generated = !(arg("password") ?? process.env.OWNER_PASSWORD);
const password = arg("password") ?? process.env.OWNER_PASSWORD ?? randomBytes(18).toString("base64url");
const name = arg("name") ?? email.split("@")[0];

const db = adminClient();
const { data: list, error: listErr } = await db.auth.admin.listUsers({ perPage: 1000 });
if (listErr) throw listErr;
const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
let id: string;
if (existing) {
  id = existing.id;
  await db.auth.admin.updateUserById(id, { app_metadata: { ...existing.app_metadata, role: "owner" }, ...(arg("password") || process.env.OWNER_PASSWORD ? { password } : {}) });
  console.log(`Existing user ${email} promoted to owner.`);
} else {
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role: "owner" }, user_metadata: { full_name: name } });
  if (error) throw error;
  id = data.user.id;
  console.log(`Owner ${email} created.`);
  if (generated) console.log(`Generated password (shown once, change it under /account): ${password}`);
}
const { error } = await db.from("profiles").update({ role: "owner", deactivated_at: null, display_name: name }).eq("id", id);
if (error) console.warn("Profile update:", error.message);
