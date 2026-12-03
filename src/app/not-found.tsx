import Link from "next/link";
import { getMessages } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getMessages();
  return (
    <main id="main" className="mx-auto flex min-h-[80svh] max-w-[1800px] flex-col justify-end px-4 pb-24 sm:px-8">
      <p className="font-display text-[28vw] font-bold leading-none tracking-tighter text-fg/10">404</p>
      <h1 className="display-lg">{t.not_found_title}</h1>
      <p className="mt-4 max-w-xl text-lg text-muted">{t.not_found_body}</p>
      <Link href="/" className="mt-8 inline-block w-fit bg-accent px-8 py-3 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#101010]">{t.back_home}</Link>
    </main>
  );
}
