"use server";
import { cookies, headers } from "next/headers";
import { getAdminClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { LOCALE_COOKIE } from "@/i18n/server";
import { cleanText } from "@/lib/utils";
import type { ActionResult } from "@/components/ui/action-form";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function setLocale(fd: FormData) {
  const s = await getSettings();
  const locale = String(fd.get("locale"));
  if (!(s.i18n.enabledLocales as string[]).includes(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

async function limited(kind: string) {
  const rl = rateLimit(`${kind}:${clientKey(await headers())}`, 5, 15 * 60_000);
  return !rl.ok;
}

export async function submitContact(_: ActionResult, fd: FormData): Promise<ActionResult> {
  if (String(fd.get("website") ?? "")) return { ok: true, message: "Thanks!" }; // honeypot
  if (await limited("contact")) return { ok: false, message: "Too many messages. Please try again later." };
  const name = cleanText(fd.get("name"), 120);
  const email = cleanText(fd.get("email"), 254);
  const subject = cleanText(fd.get("subject"), 200);
  const message = cleanText(fd.get("message"), 5000);
  if (!name || !EMAIL_RE.test(email) || !message) return { ok: false, message: "Please fill in your name, a valid email and a message." };
  const { error } = await getAdminClient().from("contact_messages").insert({ name, email, subject, message });
  if (error) return { ok: false, message: "Your message could not be saved. Please email us instead." };
  return { ok: true, message: String(fd.get("success") ?? "Thanks!") };
}

export async function submitRemovalRequest(_: ActionResult, fd: FormData): Promise<ActionResult> {
  if (String(fd.get("website") ?? "")) return { ok: true, message: "Thanks!" };
  if (await limited("removal")) return { ok: false, message: "Too many requests. Please try again later." };
  const name = cleanText(fd.get("name"), 120);
  const email = cleanText(fd.get("email"), 254);
  const photo_reference = cleanText(fd.get("photo_reference"), 2000);
  const reason = cleanText(fd.get("reason"), 4000);
  if (!name || !EMAIL_RE.test(email) || !photo_reference) return { ok: false, message: "Please fill in your name, a valid email and which photo(s)." };
  const { error } = await getAdminClient().from("removal_requests").insert({ name, email, photo_reference, reason });
  if (error) return { ok: false, message: "Your request could not be saved. Please email us instead." };
  return { ok: true, message: String(fd.get("success") ?? "Received.") };
}
