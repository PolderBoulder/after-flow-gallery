import { cleanText, isUuid } from "@/lib/utils";
import { HttpError } from "@/lib/auth";
import type { ActionResult } from "@/components/ui/action-form";

export const str = (fd: FormData, key: string, max = 5000) => cleanText(fd.get(key), max);
export const bool = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
};
/** Tri-state for "inherit" selects: "" → null */
export const triBool = (fd: FormData, key: string): boolean | null => {
  const v = fd.get(key);
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
};
export const uuid = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return isUuid(v) ? v : null;
};
export const uuids = (fd: FormData, key: string) => fd.getAll(key).filter(isUuid) as string[];
export const date = (fd: FormData, key: string) => {
  const v = str(fd, key, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
export const int = (fd: FormData, key: string, fallback: number) => {
  const n = Number.parseInt(String(fd.get(key) ?? ""), 10);
  return Number.isFinite(n) ? n : fallback;
};

/** Run an action body and convert errors to a friendly ActionResult. */
export async function attempt(fn: () => Promise<ActionResult | void>, success = "Saved"): Promise<ActionResult> {
  try {
    const r = await fn();
    return r ?? { ok: true, message: success };
  } catch (e) {
    // next/navigation redirect() throws a special error that must propagate
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    if (e instanceof HttpError) return { ok: false, message: e.message };
    const msg = e instanceof Error ? e.message : "Something went wrong";
    if (/duplicate key|unique/i.test(msg)) return { ok: false, message: "That name or URL slug is already in use." };
    console.error(e);
    return { ok: false, message: msg.length < 200 ? msg : "Something went wrong" };
  }
}
