"use server";
import { assertRole, HttpError } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { invalidate, TAGS } from "@/lib/cache";
import { audit } from "@/lib/audit";
import { attempt, str, uuid } from "@/lib/form";
import { slugify } from "@/lib/utils";
import type { ActionResult } from "@/components/ui/action-form";

type Kind = "categories" | "tags" | "photographers";
const kindOf = (fd: FormData): Kind => {
  const k = String(fd.get("kind"));
  if (k === "categories" || k === "tags" || k === "photographers") return k;
  throw new HttpError(400, "Unknown type");
};

function fields(kind: Kind, fd: FormData) {
  const name = str(fd, "name", 120);
  if (!name) throw new HttpError(400, "Name is required");
  const base = { name, slug: slugify(str(fd, "slug") || name, 80) };
  if (kind === "categories") return { ...base, description: str(fd, "description", 500), position: Number(fd.get("position") ?? 0) || 0 };
  if (kind === "photographers") {
    const website = str(fd, "website", 300);
    const instagram = str(fd, "instagram", 300);
    if (website && !/^https?:\/\//i.test(website)) throw new HttpError(400, "Website must start with http(s)://");
    return { ...base, bio: str(fd, "bio", 2000), website: website || null, instagram: instagram || null };
  }
  return base;
}

export async function saveTaxonomy(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const kind = kindOf(fd);
    const id = uuid(fd, "id");
    const db = await createUserClient();
    const values = fields(kind, fd);
    // The three tables share id/name/slug; cast once to the common shape.
    const table = db.from(kind as "tags");
    const v = values as { name: string; slug: string };
    const { error } = id ? await table.update(v).eq("id", id) : await table.insert(v);
    if (error) throw error;
    await audit(user, `${kind}.${id ? "updated" : "created"}`, kind, id ?? "", { name: values.name });
    invalidate(TAGS.gallery);
    return { ok: true, message: id ? "Saved" : `“${values.name}” added` };
  });
}

export async function deleteTaxonomy(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const kind = kindOf(fd);
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Missing id");
    const db = await createUserClient();
    const { error } = await db.from(kind as "tags").delete().eq("id", id);
    if (error) throw error;
    await audit(user, `${kind}.deleted`, kind, id);
    invalidate(TAGS.gallery);
  }, "Deleted");
}
