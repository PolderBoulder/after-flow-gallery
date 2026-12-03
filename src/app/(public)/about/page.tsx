import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { getMessages } from "@/i18n/server";

export const metadata: Metadata = { title: "About", alternates: { canonical: "/about" } };

export default async function AboutPage() {
  const [s, { t }] = await Promise.all([getSettings(), getMessages()]);
  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-24 pt-28 sm:px-8 sm:pt-36">
      <p className="eyebrow">{t.about_title}</p>
      <h1 className="mt-4 max-w-6xl display-xl">{s.about.title}</h1>
      <div className="mt-16 grid gap-10 border-t border-line pt-10 lg:grid-cols-12">
        <div className="prose-af text-lg lg:col-span-7 lg:col-start-6">
          {s.about.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
        </div>
      </div>
    </div>
  );
}
