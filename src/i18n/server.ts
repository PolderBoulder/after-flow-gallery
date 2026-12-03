import "server-only";
import { cookies } from "next/headers";
import { getSettings } from "@/lib/settings";
import { dictionaries, type Locale, type Messages } from "./messages";

export const LOCALE_COOKIE = "af_lang";

export async function getLocale(): Promise<Locale> {
  const settings = await getSettings();
  const enabled = settings.i18n.enabledLocales;
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value as Locale | undefined;
  if (fromCookie && enabled.includes(fromCookie) && fromCookie in dictionaries) return fromCookie;
  return settings.i18n.defaultLocale;
}

export async function getMessages(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}
